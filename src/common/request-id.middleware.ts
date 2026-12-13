import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import { LifecycleTracer } from './lifecycle-tracer.js';
import type { FixflowHttpRequest } from './types.js';

/**
 * Runs first for every request:
 *  - generates a request ID, attaches it to the request and returns it in X-Request-Id;
 *  - logs method, path, final status code and duration when the response finishes.
 * Because logging happens on the response "finish" event, rejected requests
 * (401 from a guard, 400 from a pipe, 404 for unknown routes) are logged too.
 * Only the path is logged: no query string, body, password, token or Authorization header.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly tracer: LifecycleTracer) {}

  use(req: FixflowHttpRequest, res: Response, next: NextFunction): void {
    const requestId = randomUUID();
    const startedAt = process.hrtime.bigint();
    const path = req.originalUrl.split('?')[0];
    const traced = this.tracer.isTracedPath(req.method, path);

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    if (traced)
      this.tracer.log(
        requestId,
        '[1] middleware RequestIdMiddleware: request ID generated and attached',
      );

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      if (traced)
        this.tracer.log(
          requestId,
          `[end] middleware RequestIdMiddleware: response finished with ${res.statusCode}`,
        );
      this.logger.log(
        `${req.method} ${path} ${res.statusCode} ${durationMs.toFixed(1)}ms requestId=${requestId}`,
      );
    });

    next();
  }
}
