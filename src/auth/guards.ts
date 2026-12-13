import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../common/decorators.js';
import { Role } from '../common/enums.js';
import { LifecycleTracer } from '../common/lifecycle-tracer.js';
import type { FixflowHttpRequest } from '../common/types.js';
import { UsersService } from '../users/users.service.js';
import type { JwtPayload } from './auth.service.js';

function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0)
    return null;
  return token;
}

/**
 * Global authentication guard (registered with APP_GUARD).
 * Every route needs a valid Bearer JWT unless marked @Public().
 * Missing, malformed, wrongly signed or expired tokens -> 401.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly tracer: LifecycleTracer,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<FixflowHttpRequest>();
    const traced = this.tracer.isTraced(context);
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (!token)
        throw new UnauthorizedException('Missing or malformed Bearer token');

      let payload: JwtPayload;
      try {
        payload = await this.jwt.verifyAsync<JwtPayload>(token, {
          algorithms: ['HS256'],
        });
      } catch (error) {
        const expired =
          error instanceof Error && error.name === 'TokenExpiredError';
        throw new UnauthorizedException(
          expired ? 'Access token has expired' : 'Invalid access token',
        );
      }
      if (!Number.isInteger(payload.sub))
        throw new UnauthorizedException('Invalid access token');

      const user = await this.users.findById(payload.sub);
      if (!user)
        throw new UnauthorizedException(
          'Account for this token no longer exists',
        );

      // Identity (and role) always come from the stored account, never from the request body.
      req.user = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      };
      if (traced)
        this.tracer.log(
          req.requestId,
          `[2] guard JwtAuthGuard: token valid, user #${user.id} (${user.role})`,
        );
      return true;
    } catch (error) {
      if (traced) {
        this.tracer.log(
          req.requestId,
          '[x] guard JwtAuthGuard: REJECTED with 401; RolesGuard, interceptors, pipes, controller and service are skipped',
        );
      }
      throw error;
    }
  }
}

/** Global role guard (runs after JwtAuthGuard). Uses @Roles(...) metadata. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tracer: LifecycleTracer,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<FixflowHttpRequest>();
    if (!req.user) throw new UnauthorizedException('Authentication required');
    if (!required.includes(req.user.role)) {
      throw new ForbiddenException(
        `This action requires role: ${required.join(' or ')}`,
      );
    }
    if (this.tracer.isTraced(context)) {
      this.tracer.log(
        req.requestId,
        `[3] guard RolesGuard: role ${req.user.role} allowed`,
      );
    }
    return true;
  }
}
