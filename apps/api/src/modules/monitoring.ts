import { Injectable, OnModuleInit, OnModuleDestroy, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Alert, AlertRule, Metric, Server } from '../database/entities';

export function exceeded(value:number,threshold:number):boolean { return value>threshold; }
export function availability(metrics:Pick<Metric,'available'>[]):number|null { return metrics.length ? Math.round(metrics.filter(m=>m.available).length/metrics.length*10000)/100:null; }
export function positiveConfig(name:string,fallback:number,min:number,max:number):number {
  const n=Number(process.env[name]??fallback);
  if(!Number.isInteger(n)||n<min||n>max) throw new Error(`${name} must be an integer from ${min} to ${max}`);
  return n;
}
@Injectable()
export class MonitoringService implements OnModuleInit,OnModuleDestroy {
  private timer?:NodeJS.Timeout;
  private busy=false;
  readonly interval=positiveConfig('MONITORING_INTERVAL_MS',15000,1000,3600000);
  readonly retentionDays=positiveConfig('METRIC_RETENTION_DAYS',30,1,365);
  private readonly logger=new Logger(MonitoringService.name);
  constructor(private readonly db:DataSource) {}
  onModuleInit():void {
    if(process.env.MONITORING_ENABLED==='false') return;
    this.timer=setInterval(()=>void this.tick(),this.interval);
    this.timer.unref();
    void this.tick();
  }
  onModuleDestroy():void { if(this.timer) clearInterval(this.timer); }
  async tick():Promise<void> {
    if(this.busy) return;
    this.busy=true;
    try {
      await this.db.transaction(async m=>{
        const [{locked}]=await m.query('SELECT pg_try_advisory_xact_lock(873421) AS locked');
        if(!locked) return;
        for(const server of await m.find(Server)) await this.record(m,server,Math.round(10+Math.random()*85),Math.round(15+Math.random()*75));
        await m.query(`DELETE FROM metrics WHERE "recordedAt" < now() - ($1::int * interval '1 day')`,[this.retentionDays]);
      });
    } catch(e) { this.logger.error(`Simulation failed: ${e instanceof Error?e.message:'unknown error'}`); }
    finally { this.busy=false; }
  }
  async record(m:EntityManager,server:Server,cpu:number,ram:number):Promise<Metric> {
    const metric=await m.save(Metric,m.create(Metric,{serverId:server.id,cpuPercent:server.status==='RUNNING'?cpu:0,ramPercent:server.status==='RUNNING'?ram:0,available:server.status==='RUNNING',recordedAt:new Date()}));
    const rules=await m.getRepository(AlertRule).createQueryBuilder('r').setLock('pessimistic_write').where('r.serverId=:serverId',{serverId:server.id}).getMany();
    for(const rule of rules) {
      if(!rule.enabled) continue;
      const current=await m.getRepository(Alert).createQueryBuilder('a').where('a.ruleId=:ruleId AND a.status<>:resolved',{ruleId:rule.id,resolved:'RESOLVED'}).getOne();
      const value=rule.metric==='CPU'?metric.cpuPercent:metric.ramPercent;
      if(exceeded(value,rule.threshold)&&!current) {
        await m.save(Alert,m.create(Alert,{ruleId:rule.id,serverId:server.id,status:'OPEN',severity:rule.severity,message:`${rule.name}: ${rule.metric} ${value}% exceeds ${rule.threshold}% (simulated)`,value,threshold:rule.threshold,openedAt:new Date()}));
      } else if(!exceeded(value,rule.threshold)&&current) {
        await m.update(Alert,current.id,{status:'RESOLVED',resolvedAt:new Date(),resolvedById:null,resolutionReason:'RECOVERY'});
      }
    }
    return metric;
  }
  async demo(serverId:string,phase:string):Promise<{metric:Metric}> {
    return this.db.transaction(async m=>{
      await m.query('SELECT pg_advisory_xact_lock(873421)');
      const server=await m.findOneBy(Server,{id:serverId});
      if(!server) throw new NotFoundException('Server not found');
      if(server.status!=='RUNNING') throw new BadRequestException('The demonstration requires a RUNNING server');
      return {metric:await this.record(m,server,phase==='BREACH'?99:10,phase==='BREACH'?99:10)};
    });
  }
}
