import { Controller, Get, Post, Patch, Delete, Body, Req, Res, Param, Query, UseGuards, HttpCode, UnauthorizedException, HttpException, ServiceUnavailableException, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiCookieAuth, ApiBody } from '@nestjs/swagger';
import { DataSource, QueryFailedError, LessThan, MoreThanOrEqual, Not } from 'typeorm';
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { SignupRequest, User } from '../database/entities';
import { AuthedRequest, SessionGuard, checkOrigin, jwtSecret, requireRole } from './auth';
import { input, uuid, LoginDto, ProfileDto, DemoDto, SignupDto } from './dto';
import { ResourceService, clean } from './resources';
import { MonitoringService } from './monitoring';

function cookieOptions() {return {httpOnly:true,secure:process.env.COOKIE_SECURE==='true',sameSite:'strict' as const,path:'/'};}
const attempts=new Map<string,{count:number,expires:number}>();
const signupAttempts=new Map<string,{count:number,expires:number}>();
function limit(map:Map<string,{count:number,expires:number}>,key:string,max:number,windowMs:number,message:string):void {
  const now=Date.now();
  for(const [k,v] of map) if(v.expires<now) map.delete(k);
  const bucket=map.get(key)||{count:0,expires:now+windowMs};
  bucket.count++;map.set(key,bucket);
  if(bucket.count>max) throw new HttpException(message,429);
}
const SIGNUP_RECEIVED={message:'Request received. An administrator will review it in the console; you can sign in once it is approved.'};
const SIGNUP_VALID_DAYS=30;
@ApiTags('Session')
@Controller('auth')
export class AuthController {
  constructor(private readonly db:DataSource) {}
  @Post('login') @HttpCode(200)
  @ApiBody({schema:{type:'object',required:['email','password'],properties:{email:{type:'string',format:'email'},password:{type:'string',format:'password'}}}})
  async login(@Body() body:unknown,@Req() req:Request,@Res({passthrough:true}) res:Response) {
    checkOrigin(req);
    const key=req.ip||'unknown',now=Date.now();
    for(const [k,v] of attempts) if(v.expires<now) attempts.delete(k);
    const bucket=attempts.get(key)||{count:0,expires:now+15*60000};
    bucket.count++;attempts.set(key,bucket);
    if(bucket.count>10) throw new HttpException('Too many sign-in attempts; retry after 15 minutes',429);
    const dto=input(LoginDto,clean(body));
    const user=await this.db.getRepository(User).createQueryBuilder('u').addSelect('u.passwordHash').where('u.email=:email',{email:dto.email.toLowerCase()}).getOne();
    // Always execute a password comparison to avoid a fast unknown-email path.
    const valid=await bcrypt.compare(dto.password,user?.passwordHash||'$2b$12$wAGV0LlVgS0xnOkB/PDCCujvdz83l6V9ZRU.d8IUmY0eH5GLXRN1a');
    if(!user||!valid) throw new UnauthorizedException('Invalid email or password');
    const token=jwt.sign({},jwtSecret(),{subject:user.id,expiresIn:'2h',issuer:'cloudops',audience:'cloudops-web',algorithm:'HS256'});
    res.cookie('cloudops_session',token,{...cookieOptions(),maxAge:2*60*60*1000});
    attempts.delete(key);
    const {passwordHash:_hash,...safe}=user;return safe;
  }
  @Get('me') @UseGuards(SessionGuard) @ApiCookieAuth()
  me(@Req() req:AuthedRequest) {return req.user;}
  @Patch('me') @UseGuards(SessionGuard) @ApiCookieAuth()
  async profile(@Body() body:unknown,@Req() req:AuthedRequest) {
    const dto=input(ProfileDto,clean(body),true);
    const changes:Partial<User>={};
    if(dto.name!==undefined) changes.name=dto.name;
    if(dto.password!==undefined) changes.passwordHash=await bcrypt.hash(dto.password,12);
    await this.db.getRepository(User).update(req.user.id,changes);
    return this.db.getRepository(User).findOneByOrFail({id:req.user.id});
  }
  @Post('logout') @HttpCode(204) @UseGuards(SessionGuard) @ApiCookieAuth()
  logout(@Res({passthrough:true}) res:Response) {res.clearCookie('cloudops_session',cookieOptions());}

  // Public Viewer self-registration. Nothing is created until an administrator approves the request
  // in the console. The response never reveals whether the email is already known.
  @Post('signup') @HttpCode(202) @ApiOperation({summary:'Request a Viewer account; an administrator approves it in the console'})
  @ApiBody({schema:{type:'object',required:['name','email','password'],properties:{name:{type:'string'},email:{type:'string',format:'email'},password:{type:'string',format:'password',minLength:12,maxLength:72}}}})
  async signup(@Body() body:unknown,@Req() req:Request) {
    checkOrigin(req);
    limit(signupAttempts,req.ip||'unknown',5,60*60000,'Too many account requests; retry later');
    const dto=input(SignupDto,clean(body));
    const email=dto.email.toLowerCase();
    if(await this.db.getRepository(User).existsBy({email})) return SIGNUP_RECEIVED;
    const requests=this.db.getRepository(SignupRequest);
    // An expired pending request must not block a new one for the same address.
    await requests.update({email,status:'PENDING',expiresAt:LessThan(new Date())},{status:'REJECTED',decidedAt:new Date(),decidedBy:'expired',passwordHash:''});
    try {
      await requests.insert({name:dto.name,email,passwordHash:await bcrypt.hash(dto.password,12),status:'PENDING',expiresAt:new Date(Date.now()+SIGNUP_VALID_DAYS*24*3600000)});
    } catch(e) {
      if(!(e instanceof QueryFailedError&&(e.driverError as {code?:string}).code==='23505')) throw e;
    }
    return SIGNUP_RECEIVED;
  }
}
// Administrators review Viewer sign-up requests here. Registered before OperationsController so these
// paths are not captured by its generic /:collection routes.
@ApiTags('Access requests') @ApiCookieAuth() @UseGuards(SessionGuard)
@Controller('signup-requests')
export class SignupRequestsController {
  constructor(private readonly db:DataSource) {}
  @Get() @ApiOperation({summary:'Pending requests first, then the 50 most recent decisions'})
  async list(@Req() req:AuthedRequest) {
    requireRole(req.user,['ADMIN']);
    const repo=this.db.getRepository(SignupRequest);
    const [pending,decided]=await Promise.all([
      repo.find({where:{status:'PENDING'},order:{createdAt:'ASC'}}),
      repo.find({where:{status:Not('PENDING')},order:{decidedAt:'DESC'},take:50}),
    ]);
    const now=new Date();
    return {pending:pending.filter(r=>r.expiresAt>=now),decided};
  }
  @Get('count') @ApiOperation({summary:'Number of pending requests (for the navigation badge)'})
  async count(@Req() req:AuthedRequest) {
    requireRole(req.user,['ADMIN']);
    return {pending:await this.db.getRepository(SignupRequest).count({where:{status:'PENDING',expiresAt:MoreThanOrEqual(new Date())}})};
  }
  @Post(':id/approve') @HttpCode(200) @ApiOperation({summary:'Create the Viewer account; the first decision wins'})
  approve(@Param('id') id:string,@Req() req:AuthedRequest) {return this.decide(id,true,req.user);}
  @Post(':id/reject') @HttpCode(200) @ApiOperation({summary:'Refuse the request; no account is created'})
  reject(@Param('id') id:string,@Req() req:AuthedRequest) {return this.decide(id,false,req.user);}
  private async decide(id:string,approve:boolean,admin:User) {
    requireRole(admin,['ADMIN']);
    uuid(id);
    return this.db.transaction(async m=>{
      const repo=m.getRepository(SignupRequest);
      const found=await repo.createQueryBuilder('r').addSelect('r.passwordHash').setLock('pessimistic_write').where('r.id=:id',{id}).getOne();
      if(!found) throw new NotFoundException('This request no longer exists');
      if(found.status!=='PENDING') throw new ConflictException(`This request was already ${found.status.toLowerCase()} by ${found.decidedBy}`);
      if(found.expiresAt<new Date()) throw new ConflictException('This request expired');
      if(approve) {
        if(await m.getRepository(User).existsBy({email:found.email})) throw new ConflictException('An account with this email already exists');
        await m.getRepository(User).insert({name:found.name,email:found.email,passwordHash:found.passwordHash,role:'VIEWER',teamId:null});
      }
      const decidedBy=`${admin.name} (${admin.email})`.slice(0,254);
      await repo.update(found.id,{status:approve?'APPROVED':'REJECTED',decidedAt:new Date(),decidedBy,passwordHash:''});
      const {passwordHash:_hash,...safe}={...found,status:approve?'APPROVED' as const:'REJECTED' as const,decidedAt:new Date(),decidedBy};
      return safe;
    });
  }
}
@ApiTags('Operations') @ApiCookieAuth() @UseGuards(SessionGuard)
@Controller()
export class OperationsController {
  constructor(private readonly resources:ResourceService,private readonly monitoring:MonitoringService) {}
  @Get('dashboard') @ApiOperation({summary:'Persisted dashboard counts and recent incidents'})
  dashboard(@Query('projectId') projectId?:string) {return this.resources.dashboard(projectId);}
  @Get('servers/:id/metrics') @ApiOperation({summary:'Bounded simulated metric history'})
  metrics(@Param('id') id:string,@Query() query:Record<string,unknown>,@Req() req:AuthedRequest) {return this.resources.metrics(id,query,req.user);}
  @Post('monitoring/demo') @HttpCode(200)
  async demo(@Body() body:unknown,@Req() req:AuthedRequest) {requireRole(req.user,['ADMIN','DEVOPS']);const dto=input(DemoDto,body);return this.monitoring.demo(dto.serverId,dto.phase);}
  @Post('alerts/:id/acknowledge') @HttpCode(200)
  acknowledge(@Param('id') id:string,@Req() req:AuthedRequest,@Body() body:unknown) {this.emptyBody(body);return this.resources.transition(id,'acknowledge',req.user);}
  @Post('alerts/:id/resolve') @HttpCode(200)
  resolve(@Param('id') id:string,@Req() req:AuthedRequest,@Body() body:unknown) {this.emptyBody(body);return this.resources.transition(id,'resolve',req.user);}
  private emptyBody(body:unknown) {if(body&&Object.keys(body).length) throw new BadRequestException('No fields are accepted');}
  @Get(':collection')
  list(@Param('collection') collection:string,@Query() query:Record<string,unknown>,@Req() req:AuthedRequest) {return this.resources.list(collection,query,req.user);}
  @Get(':collection/:id')
  get(@Param('collection') collection:string,@Param('id') id:string,@Req() req:AuthedRequest) {return this.resources.get(collection,id,req.user);}
  @Post(':collection')
  create(@Param('collection') collection:string,@Body() body:unknown,@Req() req:AuthedRequest) {return this.resources.mutate(collection,null,body,req.user);}
  @Patch(':collection/:id')
  update(@Param('collection') collection:string,@Param('id') id:string,@Body() body:unknown,@Req() req:AuthedRequest) {return this.resources.mutate(collection,id,body,req.user);}
  @Delete(':collection/:id') @HttpCode(204)
  async remove(@Param('collection') collection:string,@Param('id') id:string,@Req() req:AuthedRequest) {await this.resources.remove(collection,id,req.user);}
}
@ApiTags('Health') @Controller('health')
export class HealthController {
  constructor(private readonly db:DataSource) {}
  @Get()
  async health() {try {await this.db.query('SELECT 1');return {status:'ok',database:'ready',simulated:true};} catch {throw new ServiceUnavailableException('Database is unavailable');}}
}
