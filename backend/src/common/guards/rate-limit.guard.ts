import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { trace } from '../request-context';

const WINDOW_MS = 60_000;
const LIMITS = { read: 300, write: 30 };

/**
 * STAGE 2a — Guard.
 * Fixed-window, in-memory rate limit per IP. Writes (POST) get a much
 * tighter budget than reads so the checkout and review forms cannot be spammed.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const kind = req.method === 'GET' ? 'read' : 'write';
    const limit = LIMITS[kind];
    const key = `${kind}:${req.ip}`;
    const now = Date.now();

    let bucket = this.hits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + WINDOW_MS };
      this.hits.set(key, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(0, limit - bucket.count);
    res.setHeader('X-RateLimit-Limit', limit);
    res.setHeader('X-RateLimit-Remaining', remaining);

    if (bucket.count > limit) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', retryAfter);
      trace('guard', 'RateLimitGuard', `blocked: ${kind} budget used up`);
      throw new HttpException(
        `Too many ${kind} requests. Try again in ${retryAfter}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    trace('guard', 'RateLimitGuard', `${kind} ${bucket.count}/${limit} this minute`);
    return true;
  }
}
