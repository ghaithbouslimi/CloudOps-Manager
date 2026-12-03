import { Controller, Get, Post, Patch, Delete, Body, Req, Res, Param, Query, UseGuards, HttpCode, UnauthorizedException, HttpException, ServiceUnavailableException, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiCookieAuth, ApiBody } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../database/entities';
import { AuthedRequest, SessionGuard, checkOrigin, jwtSecret, requireRole } from './auth';
import { input, LoginDto, ProfileDto, DemoDto } from './dto';
import { ResourceService, clean } from './resources';
import { MonitoringService } from './monitoring';

function cookieOptions() {return {httpOnly:true,secure:process.env.COOKIE_SECURE==='true',sameSite:'strict' as const,path:'/'};}
const attempts=new Map<string,{count:number,expires:number}>();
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
