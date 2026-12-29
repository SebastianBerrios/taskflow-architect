import { STATUS_CODES } from 'node:http';
import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  ConflictError,
  DomainError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../domain/errors.js';

/** The only place where a business error is given an HTTP status. */
const DOMAIN_STATUS = [
  [ValidationError, 400],
  [UnauthorizedError, 401],
  [NotFoundError, 404],
  [ConflictError, 409],
  [ServiceUnavailableError, 503],
] as const;

interface Problem {
  status: number;
  code: string;
  detail: string;
  errors?: string[];
}

/** Renders every failure as RFC 9457 `application/problem+json`. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { id?: string }>();
    const response = http.getResponse<Response>();
    const { status, code, detail, errors } = describe(exception);

    if (status === 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    response
      .status(status)
      .type('application/problem+json')
      .send(
        JSON.stringify({
          type: `urn:taskflow:problem:${code}`,
          title: STATUS_CODES[status],
          status,
          detail,
          instance: request.originalUrl,
          requestId: request.id,
          errors,
        }),
      );
  }
}

function describe(exception: unknown): Problem {
  if (exception instanceof DomainError) {
    const match = DOMAIN_STATUS.find(([type]) => exception instanceof type);
    return { status: match?.[1] ?? 400, code: exception.code, detail: exception.message };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    const message = typeof body === 'string' ? body : (body as { message?: unknown }).message;
    return Array.isArray(message)
      ? {
          status,
          code: 'validation_error',
          detail: 'Request validation failed',
          errors: message.map(String),
        }
      : {
          status,
          code: slug(status),
          detail: typeof message === 'string' ? message : exception.message,
        };
  }

  // Errors raised by Express middleware, such as a malformed JSON body.
  const status = (exception as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return { status, code: slug(status), detail: (exception as Error).message };
  }

  // Never leak internals to the client.
  return { status: 500, code: 'internal_error', detail: 'Unexpected error' };
}

function slug(status: number): string {
  return (STATUS_CODES[status] ?? 'error').toLowerCase().replaceAll(' ', '_');
}
