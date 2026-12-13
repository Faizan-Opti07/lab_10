import { AsyncLocalStorage } from 'async_hooks';

/**
 * One entry per stage the request passed through, in order.
 * Sent back to the client in `meta.pipeline` so the storefront can
 * visualise the Nest request lifecycle for every call it makes.
 */
export interface PipelineStep {
  stage:
    | 'middleware'
    | 'guard'
    | 'interceptor'
    | 'pipe'
    | 'controller'
    | 'service'
    | 'filter';
  name: string;
  detail?: string;
  atMs: number;
}

export interface RequestContext {
  requestId: string;
  startedAt: bigint;
  method: string;
  path: string;
  ip: string;
  trace: PipelineStep[];
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function elapsedMs(ctx: RequestContext): number {
  return Number(process.hrtime.bigint() - ctx.startedAt) / 1e6;
}

/** Record a stage for the current request. Safe to call outside a request. */
export function trace(
  stage: PipelineStep['stage'],
  name: string,
  detail?: string,
): void {
  const ctx = requestContext.getStore();
  if (!ctx) return;
  ctx.trace.push({
    stage,
    name,
    detail,
    atMs: Math.round(elapsedMs(ctx) * 100) / 100,
  });
}

export function buildMeta(statusCode: number) {
  const ctx = requestContext.getStore();
  if (!ctx) return { statusCode };
  return {
    requestId: ctx.requestId,
    method: ctx.method,
    path: ctx.path,
    statusCode,
    durationMs: Math.round(elapsedMs(ctx) * 100) / 100,
    timestamp: new Date().toISOString(),
    pipeline: ctx.trace,
  };
}
