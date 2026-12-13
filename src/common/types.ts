import type { Request } from 'express';
import { Role } from './enums.js';

/** The identity of the caller, taken only from a verified JWT. */
export interface AuthenticatedUser {
  id: number;
  email: string;
  fullName: string;
  role: Role;
}

/** Express request after the FixFlow middleware and guards have run. */
export interface FixflowHttpRequest extends Request {
  requestId: string;
  user?: AuthenticatedUser;
}
