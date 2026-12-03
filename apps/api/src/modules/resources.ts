import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource, EntityTarget, ObjectLiteral } from 'typeorm';
import bcrypt from 'bcryptjs';
import { User, Team, Project, Environment, Server, Application, AlertRule, Alert, Metric } from '../database/entities';
import { UserDto, TeamDto, ProjectDto, EnvironmentDto, ServerDto, ApplicationDto, RuleDto, input, integer, uuid } from './dto';
import { requireRole } from './auth';
import { MonitoringService } from './monitoring';

const resources:Record<string,{entity:EntityTarget<ObjectLiteral>,dto:new()=>object,admin:boolean,filters:string[]}>= {
  users:{entity:User,dto:UserDto,admin:true,filters:['role','teamId']},
  teams:{entity:Team,dto:TeamDto,admin:true,filters:[]},
  projects:{entity:Project,dto:ProjectDto,admin:true,filters:['teamId']},
  environments:{entity:Environment,dto:EnvironmentDto,admin:true,filters:['projectId']},
  servers:{entity:Server,dto:ServerDto,admin:false,filters:['projectId','provider','region','status']},
  applications:{entity:Application,dto:ApplicationDto,admin:false,filters:['serverId','environmentId','status']},
  'alert-rules':{entity:AlertRule,dto:RuleDto,admin:false,filters:['serverId','enabled']},
  alerts:{entity:Alert,dto:RuleDto,admin:false,filters:['serverId','status','severity','projectId']},
};
function resource(name:string) { const r=resources[name]; if(!r) throw new NotFoundException('Resource not found');return r; }
export function clean(value:unknown):unknown {
  if(value && typeof value==='object' && !Array.isArray(value)) return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,typeof v==='string' && k!=='password'?v.trim():v]));
  return value;
}
@Injectable()
export class ResourceService {
  constructor(private readonly db:DataSource, private readonly monitoring:MonitoringService) {}
  async list(name:string,query:Record<string,unknown>,user:User) {
    const r=resource(name); if(name==='users') requireRole(user,['ADMIN']);
    const page=integer(query.page,1,1,100000);const limit=integer(query.limit,20,1,100);
    const allowed=['page','limit','q',...r.filters];
    if(Object.keys(query).some(k=>!allowed.includes(k))) throw new BadRequestException('Unknown filter');
    const builder=this.db.getRepository(r.entity).createQueryBuilder('r');
    if(query.q!==undefined) {
      if(typeof query.q!=='string'||query.q.length>120) throw new BadRequestException('Invalid search');
      builder.andWhere(`r.${name==='alerts'?'message':'name'} ILIKE :q`,{q:`%${query.q}%`});
    }
    for(const field of r.filters) if(query[field]!==undefined&&query[field]!=='') {
      const val=query[field];if(typeof val!=='string'||val.length>120) throw new BadRequestException('Invalid filter');
      if(field.endsWith('Id')) uuid(val);
      if(field==='projectId'&&name==='alerts') builder.andWhere('r.serverId IN (SELECT id FROM servers WHERE "projectId"=:projectId)',{projectId:val});
      else if(field==='enabled') {
        if(!['true','false'].includes(val)) throw new BadRequestException('Invalid enabled filter');
        builder.andWhere('r.enabled=:enabled',{enabled:val==='true'});
      } else builder.andWhere(`r.${field}=:${field}`,{[field]:val});
    }
    builder.orderBy(`r.${name==='alerts'?'openedAt':'id'}`,name==='alerts'?'DESC':'ASC').addOrderBy('r.id','ASC');
    const [items,total]=await builder.skip((page-1)*limit).take(limit).getManyAndCount();
    return {items,total,page,limit};
  }
  async get(name:string,id:string,user:User) {
    const r=resource(name); if(name==='users') requireRole(user,['ADMIN']);
    const item=await this.db.getRepository(r.entity).findOneBy({id:uuid(id)});
    if(!item) throw new NotFoundException('Resource not found');return item;
  }
  async mutate(name:string,id:string|null,body:unknown,user:User) {
    const r=resource(name);if(name==='alerts') throw new NotFoundException('Use incident transition endpoints');
    requireRole(user,r.admin?['ADMIN']:['ADMIN','DEVOPS']);
    const data:Record<string,unknown>={...input(r.dto,clean(body),!!id)};
    if(data.email) data.email=String(data.email).toLowerCase();
    if(data.password) {data.passwordHash=await bcrypt.hash(String(data.password),12);delete data.password;}
    return this.db.transaction(async m=>{
      const repo=m.getRepository(r.entity);
      let previous:ObjectLiteral|null=null;
      if(name==='users') await m.query('SELECT pg_advisory_xact_lock(873422)');
      if(id) {
        previous=await repo.findOne({where:{id:uuid(id)},lock:{mode:'pessimistic_write'}});
        if(!previous) throw new NotFoundException('Resource not found');
        if(name==='users' && previous.role==='ADMIN' && data.role && data.role!=='ADMIN' && await m.count(User,{where:{role:'ADMIN'}})<=1) throw new ConflictException('The last administrator cannot be demoted');
      }
      if(name==='applications') {
        const merged={...previous,...data};
        const server=await m.findOneBy(Server,{id:String(merged.serverId)});
        const environment=await m.findOneBy(Environment,{id:String(merged.environmentId)});
        if(!server||!environment||server.projectId!==environment.projectId) throw new ConflictException('Server and environment must belong to the same project');
      }
      if(name==='alert-rules'&&id) {
        await m.createQueryBuilder().update(Alert).set({status:'RESOLVED',resolvedAt:new Date(),resolvedById:null,resolutionReason:data.enabled===false?'RULE_DISABLED':'RULE_CHANGED'}).where('"ruleId"=:id AND status<>:resolved',{id,resolved:'RESOLVED'}).execute();
      }
      const saved=await repo.save(repo.create({...previous,...data}));
      const {passwordHash:_hash,...safe}=saved;
      return safe;
    });
  }
  async remove(name:string,id:string,user:User):Promise<void> {
    const r=resource(name);if(name==='alerts') throw new NotFoundException('Incident history cannot be deleted');
    requireRole(user,r.admin?['ADMIN']:['ADMIN','DEVOPS']);
    await this.db.transaction(async m=>{
      if(name==='users') {
        await m.query('SELECT pg_advisory_xact_lock(873422)');
        if(id===user.id) throw new ConflictException('Cannot delete your own account');
        const target=await m.findOneBy(User,{id:uuid(id)});
        if(target?.role==='ADMIN'&&await m.count(User,{where:{role:'ADMIN'}})<=1) throw new ConflictException('The last administrator cannot be deleted');
      }
      const result=await m.getRepository(r.entity).delete(uuid(id));
      if(!result.affected) throw new NotFoundException('Resource not found');
    });
  }
  async transition(id:string,action:'acknowledge'|'resolve',user:User) {
    requireRole(user,['ADMIN','DEVOPS']);
    return this.db.transaction(async m=>{
      const incident=await m.findOne(Alert,{where:{id:uuid(id)},lock:{mode:'pessimistic_write'}});
      if(!incident) throw new NotFoundException('Incident not found');
      if(action==='acknowledge') {
        if(incident.status==='RESOLVED') throw new ConflictException('A resolved incident cannot be acknowledged');
        if(incident.status==='OPEN') Object.assign(incident,{status:'ACKNOWLEDGED',acknowledgedAt:new Date(),acknowledgedById:user.id});
      } else if(incident.status!=='RESOLVED') Object.assign(incident,{status:'RESOLVED',resolvedAt:new Date(),resolvedById:user.id,resolutionReason:'MANUAL'});
      return m.save(incident);
    });
  }
  async metrics(id:string,query:Record<string,unknown>,user:User) {
    await this.get('servers',id,user);
    if(Object.keys(query).some(k=>!['hours','limit'].includes(k))) throw new BadRequestException('Unknown filter');
    const hours=integer(query.hours,24,1,168),limit=integer(query.limit,240,1,1000);
    const rows=await this.db.query(`SELECT *, count(*) OVER()::int AS "windowTotal", avg(CASE WHEN available THEN 100.0 ELSE 0 END) OVER()::float8 AS "windowAvailability" FROM metrics WHERE "serverId"=$1 AND "recordedAt">=now()-($2::int*interval '1 hour') ORDER BY "recordedAt" DESC,id DESC LIMIT $3`,[id,hours,limit]);
    const latest=await this.db.getRepository(Metric).findOne({where:{serverId:id},order:{recordedAt:'DESC'}});
    return {items:rows.map(({windowTotal:_total,windowAvailability:_availability,...m}:Record<string,unknown>)=>m).reverse(),total:rows[0]?.windowTotal||0,page:1,limit,availabilityPercent:rows[0]?.windowAvailability??null,latest,simulated:true};
  }
  async dashboard(projectId?:string) {
    if(projectId) {uuid(projectId);if(!await this.db.getRepository(Project).existsBy({id:projectId})) throw new NotFoundException('Project not found');}
    const servers=await this.db.getRepository(Server).find({where:projectId?{projectId}:{}});
    const ids=servers.map(s=>s.id);
    const samples:Metric[]=ids.length?await this.db.query('SELECT DISTINCT ON ("serverId") * FROM metrics WHERE "serverId"=ANY($1::uuid[]) ORDER BY "serverId","recordedAt" DESC,id DESC',[ids]):[];
    const activeAlerts={INFO:0,WARNING:0,CRITICAL:0};
    const groups: {severity:keyof typeof activeAlerts,count:string}[]=ids.length?await this.db.query(`SELECT severity,count(*) FROM alerts WHERE "serverId"=ANY($1::uuid[]) AND status<>'RESOLVED' GROUP BY severity`,[ids]):[];
    for(const group of groups) activeAlerts[group.severity]=Number(group.count);
    const recentIncidents=ids.length?await this.db.query('SELECT * FROM alerts WHERE "serverId"=ANY($1::uuid[]) ORDER BY "openedAt" DESC,id DESC LIMIT 8',[ids]):[];
    const staleBefore=Date.now()-Math.max(this.monitoring.interval*3,60000);
    const fresh=samples.filter(m=>new Date(m.recordedAt).getTime()>=staleBefore);
    const available=fresh.filter(m=>m.available).length;
    const counts={projects:await this.db.getRepository(Project).count({where:projectId?{id:projectId}:{}}),servers:servers.length,applications:ids.length?Number((await this.db.query('SELECT count(*) FROM applications WHERE "serverId"=ANY($1::uuid[])',[ids]))[0].count):0,available,unavailable:fresh.length-available,noData:servers.length-fresh.length};
    return {counts,activeAlerts,recentIncidents,utilization:servers.map(s=>{const m=fresh.find(x=>x.serverId===s.id);return {serverId:s.id,name:s.name,cpuPercent:m?.cpuPercent??null,ramPercent:m?.ramPercent??null,recordedAt:m?.recordedAt??null};}),simulated:true};
  }
}
