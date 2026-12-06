import { plainToInstance } from 'class-transformer';
import { validateSync, IsString, Length, IsEmail, IsIn, IsUUID, IsOptional, IsInt, Min, Max, IsNumber, IsIP, IsBoolean, MaxLength } from 'class-validator';
import { BadRequestException } from '@nestjs/common';

class Named { @IsString() @Length(1,120) name!: string; }
export class LoginDto { @IsEmail() @MaxLength(254) email!: string; @IsString() @Length(1,72) password!: string; }
export class UserDto extends Named {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Length(12,72) password!: string;
  @IsIn(['ADMIN','DEVOPS','VIEWER']) role!: string;
  @IsOptional() @IsUUID() teamId?: string | null;
}
export class ProfileDto extends Named { @IsOptional() @IsString() @Length(12,72) password?: string; }
export class TeamDto extends Named { @IsOptional() @IsString() @MaxLength(2000) description?: string; }
export class ProjectDto extends TeamDto { @IsUUID() teamId!: string; }
export class EnvironmentDto { @IsIn(['DEVELOPMENT','STAGING','PRODUCTION']) name!: string; @IsUUID() projectId!: string; }
export class ServerDto extends Named {
  @IsString() @Length(1,120) provider!: string;
  @IsString() @Length(1,120) region!: string;
  @IsInt() @Min(1) @Max(1024) cpuCores!: number;
  @IsNumber() @Min(0.1) @Max(1048576) ramGb!: number;
  @IsNumber() @Min(0.1) @Max(104857600) storageGb!: number;
  @IsIP() ipAddress!: string;
  @IsIn(['RUNNING','STOPPED','MAINTENANCE']) status!: string;
  @IsUUID() projectId!: string;
}
export class ApplicationDto extends Named {
  @IsString() @Length(1,120) version!: string;
  @IsIn(['RUNNING','STOPPED','DEPLOYING']) status!: string;
  @IsUUID() serverId!: string;
  @IsUUID() environmentId!: string;
}
export class RuleDto extends Named {
  @IsUUID() serverId!: string;
  @IsIn(['CPU','RAM']) metric!: string;
  @IsNumber() @Min(0) @Max(100) threshold!: number;
  @IsIn(['INFO','WARNING','CRITICAL']) severity!: string;
  @IsBoolean() enabled!: boolean;
}
export class SignupDto extends Named { @IsEmail() @MaxLength(254) email!: string; @IsString() @Length(12,72) password!: string; }
export class DemoDto { @IsUUID() serverId!: string; @IsIn(['BREACH','RECOVERY']) phase!: string; }

export function input<T extends object>(type: new()=>T, value: unknown, partial=false): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('A JSON object is required');
  if (partial && Object.keys(value).length === 0) throw new BadRequestException('At least one field is required');
  if(Object.entries(value).some(([key,v])=>v===null&&key!=='teamId')) throw new BadRequestException('Only teamId can be null');
  const instance = plainToInstance(type,value);
  const errors=validateSync(instance,{whitelist:true,forbidNonWhitelisted:true,skipMissingProperties:partial});
  if(errors.length) throw new BadRequestException(errors.flatMap(e=>Object.values(e.constraints || {})));
  if ('password' in instance && typeof instance.password === 'string' && Buffer.byteLength(instance.password,'utf8')>72) throw new BadRequestException('Password must be at most 72 UTF-8 bytes');
  return instance;
}
export function uuid(id:string):string {
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw new BadRequestException('Invalid UUID');
  return id;
}
export function integer(value: unknown, fallback:number,min:number,max:number):number {
  if(value===undefined) return fallback;
  const result=Number(value);
  if(typeof value!=='string' || !/^\d+$/.test(value) || !Number.isInteger(result)||result<min||result>max) throw new BadRequestException(`Expected an integer from ${min} to ${max}`);
  return result;
}
