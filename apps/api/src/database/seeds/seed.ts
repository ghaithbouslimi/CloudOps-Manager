import bcrypt from 'bcryptjs';
import { makeDataSource } from '../data-source';
import { User, Team, Project, Environment, Server, Application, AlertRule, Metric } from '../entities';

async function seed() {
  const passwords=[process.env.DEMO_ADMIN_PASSWORD,process.env.DEMO_DEVOPS_PASSWORD,process.env.DEMO_VIEWER_PASSWORD];
  if(passwords.some(p=>!p||p.length<12||Buffer.byteLength(p)>72)) throw new Error('Set DEMO_ADMIN_PASSWORD, DEMO_DEVOPS_PASSWORD and DEMO_VIEWER_PASSWORD (12 characters minimum, 72 UTF-8 bytes maximum)');
  const db=await makeDataSource().initialize();
  try {
    await db.transaction(async m=>{
      await m.query('SELECT pg_advisory_xact_lock(873423)');
      let team=await m.findOneBy(Team,{name:'Platform Engineering'});
      if(!team) team=await m.save(Team,m.create(Team,{name:'Platform Engineering',description:'CloudOps demonstration team'}));
      for(const [i,role] of ['ADMIN','DEVOPS','VIEWER'].entries()) {
        const email=`${role.toLowerCase()}@cloudops.local`;
        if(!await m.findOneBy(User,{email})) await m.save(User,m.create(User,{name:role==='ADMIN'?'Alex Morgan':role==='DEVOPS'?'Jordan Lee':'Sam Taylor',email,role:role as User['role'],teamId:team.id,passwordHash:await bcrypt.hash(passwords[i]!,12)}));
      }
      let project=await m.findOneBy(Project,{name:'Commerce Platform',teamId:team.id});
      if(!project) project=await m.save(Project,m.create(Project,{name:'Commerce Platform',description:'Customer storefront and services',teamId:team.id}));
      const environments=[];
      for(const name of ['DEVELOPMENT','STAGING','PRODUCTION']) {
        let env=await m.findOneBy(Environment,{name,projectId:project.id});
        if(!env) env=await m.save(Environment,m.create(Environment,{name,projectId:project.id}));environments.push(env);
      }
      for(const [i,name] of ['web-production-01','api-production-01','staging-worker-01'].entries()) {
        let server=await m.findOneBy(Server,{name,projectId:project.id});
        if(!server) server=await m.save(Server,m.create(Server,{name,projectId:project.id,provider:i===2?'Local VM':'OVH',region:i===2?'local':'eu-west',cpuCores:i===2?2:4,ramGb:i===2?4:8,storageGb:80,ipAddress:`192.0.2.${10+i}`,status:'RUNNING'}));
        const appName=['Storefront','Commerce API','Background Worker'][i];
        if(!await m.findOneBy(Application,{name:appName,serverId:server.id})) await m.save(Application,m.create(Application,{name:appName,version:'1.0.0',status:'RUNNING',serverId:server.id,environmentId:environments[i===2?1:2].id}));
        if(!await m.findOneBy(AlertRule,{name:'High CPU',serverId:server.id})) await m.save(AlertRule,m.create(AlertRule,{name:'High CPU',serverId:server.id,metric:'CPU',threshold:85,severity:'CRITICAL',enabled:true}));
        if(!await m.count(Metric,{where:{serverId:server.id}})) {
          const samples=Array.from({length:24},(_,n)=>m.create(Metric,{serverId:server!.id,cpuPercent:25+((n*7+i*13)%45),ramPercent:35+((n*5+i*9)%35),available:true,recordedAt:new Date(Date.now()-(23-n)*60000)}));
          await m.save(Metric,samples);
        }
      }
    });
    console.log('Demo seed complete. Existing users/passwords and resources were preserved. Accounts: admin@cloudops.local, devops@cloudops.local, viewer@cloudops.local');
  } finally {await db.destroy();}
}
void seed().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exit(1);});
