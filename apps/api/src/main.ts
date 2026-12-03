import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { QueryFailedError } from 'typeorm';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Response } from 'express';
import { AppModule } from './app';
import { jwtSecret } from './modules/auth';
import { documentResources } from './openapi';

@Catch()
class SafeExceptionFilter implements ExceptionFilter {
  catch(error:unknown,host:ArgumentsHost) {
    const res=host.switchToHttp().getResponse<Response>();
    if(error instanceof HttpException) {res.status(error.getStatus()).json(error.getResponse());return;}
    if(error instanceof QueryFailedError) {
      const code=(error.driverError as {code?:string}).code;
      if(['23001','23503','23505','23514','23502'].includes(code||'')) {res.status(409).json({statusCode:409,message:'This change conflicts with an existing record or resource relationship'});return;}
      if(code==='22P02') {res.status(400).json({statusCode:400,message:'Invalid field value'});return;}
    }
    Logger.error(error instanceof Error?error.message:'Unknown error','Request');
    res.status(500).json({statusCode:500,message:'An unexpected server error occurred'});
  }
}
async function bootstrap() {
  jwtSecret();
  const origin=process.env.APP_ORIGIN||'http://localhost:8088';
  if(new URL(origin).origin!==origin) throw new Error('APP_ORIGIN must be a URL origin without a trailing slash');
  const app=await NestFactory.create(AppModule,{bodyParser:true});
  app.setGlobalPrefix('api');app.use(helmet());app.use(cookieParser());
  app.useGlobalFilters(new SafeExceptionFilter());
  const config=new DocumentBuilder().setTitle('CloudOps Manager API').setDescription('Simulated infrastructure monitoring. See docs/api-contract.md for exact resource schemas. All mutations require the configured Origin header.').setVersion('1.0.0').addCookieAuth('cloudops_session').build();
  SwaggerModule.setup('api/docs',app,documentResources(SwaggerModule.createDocument(app,config)));
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT||3001),'0.0.0.0');
}
void bootstrap().catch(e=>{Logger.error(e instanceof Error?e.message:String(e));process.exit(1);});
