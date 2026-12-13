import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { buildMeta, trace } from '../request-context';

/**
 * STAGE 7 — Exception filter.
 * Anything thrown by a guard, pipe, controller or service ends up here and
 * leaves as the same JSON shape. Unknown errors never leak stack traces.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Something went wrong on our side.';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const b = body as Record<string, unknown>;
        message = Array.isArray(b.message) ? 'Validation failed' : String(b.message ?? message);
        details = b.details ?? (Array.isArray(b.message) ? b.message : undefined);
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    trace('filter', 'AllExceptionsFilter', `${status} ${message}`);
    const meta = buildMeta(status);
    res.setHeader('X-Response-Time', `${meta['durationMs'] ?? 0}ms`);
    res.status(status).json({
      success: false,
      error: { statusCode: status, message, ...(details ? { details } : {}) },
      meta,
    });
  }
}
