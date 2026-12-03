import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Request } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../database/entities';

export type AuthedRequest = Request & { user: User };
export function jwtSecret():string {
  const secret=process.env.JWT_SECRET;
  if(!secret||Buffer.byteLength(secret)<32) throw new Error('JWT_SECRET must contain at least 32 bytes');
  return secret;
}
export function requireRole(user:User, roles:string[]):void {
  if(!roles.includes(user.role)) throw new ForbiddenException('This role cannot perform that action');
}
export function checkOrigin(req:Request):void {
  if(!['GET','HEAD','OPTIONS'].includes(req.method)) {
    const allowed = process.env.APP_ORIGIN || 'http://localhost:8088';
    if(req.get('origin')!==allowed) throw new ForbiddenException('Request origin is not allowed');
    if(req.get('sec-fetch-site')==='cross-site') throw new ForbiddenException('Cross-site request denied');
  }
}
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly db:DataSource) {}
  async canActivate(context:ExecutionContext):Promise<boolean> {
    const req=context.switchToHttp().getRequest<AuthedRequest>();
    checkOrigin(req);
    try {
      const claims=jwt.verify(req.cookies?.cloudops_session || '',jwtSecret(),{algorithms:['HS256'],issuer:'cloudops',audience:'cloudops-web'});
      if(typeof claims==='string'||!claims.sub) throw new Error('Invalid token');
      const user=await this.db.getRepository(User).findOneBy({id:claims.sub});
      if(!user) throw new Error('Invalid token');
      req.user=user;
    } catch { throw new UnauthorizedException('Please sign in'); }
    return true;
  }
}
