import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { requestContext, trace, elapsedMs } from '../request-context';

/**
 * STAGE 1 — Middleware.
 * Runs before routing decisions are enforced. Gives every request an ID,
 * a trace buffer, baseline security headers and an access log line.
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const incoming = req.header('x-request-id');
    const requestId =
      incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();

    const ctx = {
      requestId,
      startedAt: process.hrtime.bigint(),
      method: req.method,
      path: req.originalUrl.split('?')[0],
      ip: req.ip || req.socket.remoteAddress || 'unknown',
      trace: [],
    };

    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');

    res.on('finish', () => {
      this.logger.log(
        `${requestId.slice(0, 8)} ${req.method} ${req.originalUrl} -> ${res.statusCode} (${elapsedMs(ctx).toFixed(1)}ms)`,
      );
    });

    requestContext.run(ctx, () => {
      trace('middleware', 'RequestContextMiddleware', `id ${requestId.slice(0, 8)}, security headers set`);
      next();
    });
  }
}
