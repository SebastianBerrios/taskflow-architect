import { Module, type DynamicModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { CoreModule } from './shared/core.module.js';
import { loggerOptions } from './shared/http/logger-options.js';
import type { AppConfig } from './shared/infrastructure/config.js';
import { MessagingModule } from './shared/messaging.module.js';
import { TasksModule } from './tasks/tasks.module.js';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot(loggerOptions(config.logLevel)),
        CoreModule.forRoot(config),
        AuthModule,
        TasksModule,
        ReportsModule,
        MessagingModule,
        HealthModule,
      ],
    };
  }
}
