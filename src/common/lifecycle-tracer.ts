import { ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { AppConfig } from '../config/env.validation.js';
import { TRACE_LIFECYCLE_KEY } from './decorators.js';

/** The single instrumented route used for the lifecycle evidence. */
export const TRACED_ROUTE = { method: 'POST', path: '/api/requests' } as const;

/**
 * Stateless helper that prints "[Lifecycle]" lines for the instrumented route.
 * It keeps no per-request data in fields; the request ID is passed in on every call.
 */
@Injectable()
export class LifecycleTracer {
  private readonly logger = new Logger('Lifecycle');

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  get enabled(): boolean {
    return this.config.get('LIFECYCLE_TRACE', { infer: true });
  }

  /** True when tracing is on and the handler is decorated with @TraceLifecycle(). */
  isTraced(context: ExecutionContext): boolean {
    if (!this.enabled || context.getType() !== 'http') return false;
    return (
      this.reflector.getAllAndOverride<boolean>(TRACE_LIFECYCLE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }

  isTracedPath(method: string, path: string): boolean {
    return (
      this.enabled &&
      method === TRACED_ROUTE.method &&
      path === TRACED_ROUTE.path
    );
  }

  log(requestId: string | undefined, stage: string): void {
    this.logger.log(`[${requestId ?? 'no-request-id'}] ${stage}`);
  }
}
