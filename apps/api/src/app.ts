import { Module, Injectable, OnApplicationShutdown } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { makeDataSource } from './database/data-source';
import { AuthController, HealthController, OperationsController, SignupRequestsController } from './modules/controllers';
import { SessionGuard } from './modules/auth';
import { MonitoringService } from './modules/monitoring';
import { ResourceService } from './modules/resources';

@Injectable()
class DatabaseShutdown implements OnApplicationShutdown {
  constructor(private readonly db:DataSource) {}
  async onApplicationShutdown():Promise<void> {if(this.db.isInitialized) await this.db.destroy();}
}
@Module({controllers:[AuthController,HealthController,SignupRequestsController,OperationsController],providers:[{provide:DataSource,useFactory:async()=>makeDataSource().initialize()},SessionGuard,MonitoringService,ResourceService,DatabaseShutdown]})
export class AppModule {}
