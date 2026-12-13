import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Response } from 'express';
import { Observable, map, timeout, catchError, throwError, TimeoutError } from 'rxjs';
import { RequestTimeoutException } from '@nestjs/common';
import { buildMeta, trace } from '../request-context';

const HANDLER_TIMEOUT_MS = 5_000;

/**
 * STAGE 3 / 6 — Interceptor (wraps pipes + handler).
 * Before: records which controller method will run, starts a timeout.
 * After: wraps every success in { success, data, meta } and sets timing headers.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const handler = `${context.getClass().name}.${context.getHandler().name}`;
    trace('interceptor', 'ResponseEnvelopeInterceptor', `before -> ${handler}`);

    return next.handle().pipe(
      timeout(HANDLER_TIMEOUT_MS),
      catchError((err) =>
        throwError(() =>
          err instanceof TimeoutError ? new RequestTimeoutException('Handler took too long') : err,
        ),
      ),
      map((data) => {
        const res = context.switchToHttp().getResponse<Response>();
        trace('interceptor', 'ResponseEnvelopeInterceptor', 'after: wrapped response');
        const meta = buildMeta(res.statusCode);
        res.setHeader('X-Response-Time', `${meta['durationMs'] ?? 0}ms`);
        return { success: true, data, meta };
      }),
    );
  }
}
