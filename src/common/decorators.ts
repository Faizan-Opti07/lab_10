import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Role } from './enums.js';
import type { AuthenticatedUser, FixflowHttpRequest } from './types.js';

export const IS_PUBLIC_KEY = 'fixflow:isPublic';
export const ROLES_KEY = 'fixflow:roles';
export const TRACE_LIFECYCLE_KEY = 'fixflow:traceLifecycle';

/** Marks a route as public (skips JwtAuthGuard). Only register/login use this. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restricts a route to the listed roles (checked by RolesGuard). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Turns on lifecycle trace logging for one route (used on POST /api/requests). */
export const TraceLifecycle = () => SetMetadata(TRACE_LIFECYCLE_KEY, true);

/** Injects the authenticated user that JwtAuthGuard attached to the request. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined =>
    ctx.switchToHttp().getRequest<FixflowHttpRequest>().user,
);
