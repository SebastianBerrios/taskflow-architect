import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import type { AppConfig } from '../shared/infrastructure/config.js';
import { APP_CONFIG } from '../shared/tokens.js';
import { ReportsController } from './http/reports.controller.js';
import { HttpReportGateway } from './infrastructure/http-report.gateway.js';
import { REPORT_GATEWAY } from './tokens.js';

@Module({
  imports: [AuthModule],
  controllers: [ReportsController],
  providers: [
    {
      provide: REPORT_GATEWAY,
      useFactory: ({ reports }: AppConfig) => new HttpReportGateway(reports),
      inject: [APP_CONFIG],
    },
  ],
})
export class ReportsModule {}
