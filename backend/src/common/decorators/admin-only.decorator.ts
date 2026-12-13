import { SetMetadata } from '@nestjs/common';

export const ADMIN_ONLY_KEY = 'adminOnly';

/** Marks a route as staff-only. Enforced by ApiKeyGuard. */
export const AdminOnly = () => SetMetadata(ADMIN_ONLY_KEY, true);
