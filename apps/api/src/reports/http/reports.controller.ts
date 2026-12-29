import { Controller, Get, Inject, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../../auth/application/ports.js';
import { CurrentUser, JwtAuthGuard } from '../../auth/http/jwt-auth.guard.js';
import {
  REPORT_FORMATS,
  type ReportFormat,
  type ReportGateway,
} from '../application/report.gateway.js';
import { REPORT_GATEWAY } from '../tokens.js';

export class ReportQueryDto {
  @ApiPropertyOptional({ enum: REPORT_FORMATS, default: 'json' })
  @IsIn(REPORT_FORMATS)
  format: ReportFormat = 'json';
}

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(@Inject(REPORT_GATEWAY) private readonly reports: ReportGateway) {}

  @Get('tasks')
  async tasks(
    @CurrentUser() user: AuthenticatedUser,
    @Query() { format }: ReportQueryDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<string> {
    const report = await this.reports.fetchTaskReport(user.id, format);
    response.setHeader('Content-Type', report.contentType);
    if (format === 'csv') {
      response.setHeader('Content-Disposition', 'attachment; filename="task-report.csv"');
    }
    return report.body;
  }
}
