import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';

const SAFE_ID = /^[\w-]{8,64}$/;

/** JSON logs to stdout, one request id shared with Nginx, no credentials. */
export function loggerOptions(level: string): Params {
  return {
    pinoHttp: {
      level,
      genReqId: (request: IncomingMessage, response: ServerResponse) => {
        const incoming = request.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && SAFE_ID.test(incoming) ? incoming : randomUUID();
        response.setHeader('x-request-id', id);
        return id;
      },
      redact: ['req.headers.authorization', 'req.headers.cookie'],
      autoLogging: {
        // Health checks run every few seconds and would bury everything else.
        ignore: (request: IncomingMessage) => request.url?.startsWith('/api/health') ?? false,
      },
    },
  };
}
