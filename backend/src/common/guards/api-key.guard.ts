import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'crypto';
import { Request } from 'express';
import { ADMIN_ONLY_KEY } from '../decorators/admin-only.decorator';
import { trace } from '../request-context';

export const ADMIN_API_KEY = process.env.ADMIN_API_KEY || 'void-lab-admin';

/**
 * STAGE 2b — Guard.
 * Routes tagged @AdminOnly() (customer lists, order book, catalog writes)
 * require the `x-api-key` header. Shoppers' routes stay public.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const adminOnly = this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!adminOnly) {
      trace('guard', 'ApiKeyGuard', 'public route, no key needed');
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const provided = Buffer.from(req.header('x-api-key') || '');
    const expected = Buffer.from(ADMIN_API_KEY);
    const ok =
      provided.length === expected.length && timingSafeEqual(provided, expected);

    if (!ok) {
      trace('guard', 'ApiKeyGuard', 'denied: missing or wrong x-api-key');
      throw new UnauthorizedException('This route is for store staff. Send a valid x-api-key header.');
    }

    trace('guard', 'ApiKeyGuard', 'staff key accepted');
    return true;
  }
}
