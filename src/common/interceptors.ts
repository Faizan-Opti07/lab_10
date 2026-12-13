import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, catchError, map, tap, throwError } from 'rxjs';
import { LifecycleTracer } from './lifecycle-tracer.js';
import type { FixflowHttpRequest } from './types.js';

export interface SuccessEnvelope<T> {
  success: true;
  data: T;
  requestId: string;
}

function isEnvelope(value: unknown): value is SuccessEnvelope<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { success?: unknown }).success === true &&
    'data' in value &&
    'requestId' in value
  );
}

/**
 * Global interceptor: wraps successful responses as { success: true, data, requestId }.
 * - The HTTP status code set by the route (201, 200) is not touched.
 * - Already-wrapped values are returned unchanged, so nothing is wrapped twice.
 * - Errors are not caught here; they flow to Nest's standard exception layer.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly tracer: LifecycleTracer) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<FixflowHttpRequest>();
    const traced = this.tracer.isTraced(context);
    if (traced)
      this.tracer.log(
        req.requestId,
        '[4] interceptor ResponseEnvelopeInterceptor (global): entered',
      );

    return next.handle().pipe(
      map((data: unknown) => {
        if (isEnvelope(data)) return data;
        if (traced)
          this.tracer.log(
            req.requestId,
            '[10] interceptor ResponseEnvelopeInterceptor (global): wrapping data in success envelope',
          );
        return {
          success: true as const,
          data: data ?? null,
          requestId: req.requestId,
        };
      }),
    );
  }
}

/**
 * Route-scoped interceptor applied only to the instrumented route (POST /api/requests).
 * Logs entry, successful return, and the error path, then rethrows errors unchanged.
 */
@Injectable()
export class LifecycleTraceInterceptor implements NestInterceptor {
  constructor(private readonly tracer: LifecycleTracer) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!this.tracer.isTraced(context)) return next.handle();
    const req = context.switchToHttp().getRequest<FixflowHttpRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    this.tracer.log(
      req.requestId,
      '[5] interceptor LifecycleTraceInterceptor (route): entered, pipes run next',
    );

    return next.handle().pipe(
      tap(() =>
        this.tracer.log(
          req.requestId,
          `[9] interceptor LifecycleTraceInterceptor (route): handler returned, status ${res.statusCode}`,
        ),
      ),
      catchError((error: unknown) => {
        const status = error instanceof HttpException ? error.getStatus() : 500;
        const name = error instanceof Error ? error.constructor.name : 'Error';
        this.tracer.log(
          req.requestId,
          `[x] interceptor LifecycleTraceInterceptor (route): error path ${name} ${status}; no success envelope, error rethrown to Nest exception layer`,
        );
        return throwError(() => error);
      }),
    );
  }
}
