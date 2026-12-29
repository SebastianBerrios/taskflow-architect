export const REPORT_FORMATS = ['json', 'csv'] as const;

export type ReportFormat = (typeof REPORT_FORMATS)[number];

export interface RenderedReport {
  contentType: string;
  body: string;
}

/**
 * Port to whoever computes the reports. The API only authenticates and forwards:
 * there is no business rule here, so there is no use case in between.
 */
export interface ReportGateway {
  fetchTaskReport(ownerId: string, format: ReportFormat): Promise<RenderedReport>;
}
