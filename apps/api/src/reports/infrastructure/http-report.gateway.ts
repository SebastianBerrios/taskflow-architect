import { Logger } from '@nestjs/common';
import { ServiceUnavailableError } from '../../shared/domain/errors.js';
import type {
  RenderedReport,
  ReportFormat,
  ReportGateway,
} from '../application/report.gateway.js';

export class HttpReportGateway implements ReportGateway {
  private readonly logger = new Logger(HttpReportGateway.name);

  constructor(
    private readonly options: {
      workerUrl: string;
      internalToken: string;
      timeoutMs: number;
    },
  ) {}

  async fetchTaskReport(ownerId: string, format: ReportFormat): Promise<RenderedReport> {
    const url = new URL('/reports/tasks', this.options.workerUrl);
    url.searchParams.set('owner_id', ownerId);
    url.searchParams.set('format', format);

    try {
      const response = await fetch(url, {
        headers: { 'X-Internal-Token': this.options.internalToken },
        // A slow worker must not pile up requests in the API.
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (!response.ok) throw new Error(`worker answered ${response.status}`);
      return {
        contentType: response.headers.get('content-type') ?? 'application/json',
        body: await response.text(),
      };
    } catch (error) {
      this.logger.warn(`Report service failed: ${(error as Error).message}`);
      throw new ServiceUnavailableError(
        'The report service is not available right now; try again in a moment',
      );
    }
  }
}
