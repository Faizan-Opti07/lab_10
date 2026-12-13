import { ConflictException } from '@nestjs/common';
import { RequestStatus } from '../common/enums.js';

const { OPEN, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED, CANCELLED } =
  RequestStatus;

/**
 * The only allowed status transitions. Everything else is forbidden.
 *   OPEN -> ASSIGNED        dispatcher (eligible technician with capacity)
 *   OPEN -> CANCELLED       owning requester
 *   ASSIGNED -> IN_PROGRESS assigned technician
 *   IN_PROGRESS -> RESOLVED assigned technician (resolution note)
 *   RESOLVED -> CLOSED      owning requester
 *   RESOLVED -> OPEN        owning requester (reopen reason)
 * CLOSED and CANCELLED are terminal.
 */
export const ALLOWED_TRANSITIONS: Readonly<
  Record<RequestStatus, readonly RequestStatus[]>
> = {
  [OPEN]: [ASSIGNED, CANCELLED],
  [ASSIGNED]: [IN_PROGRESS],
  [IN_PROGRESS]: [RESOLVED],
  [RESOLVED]: [CLOSED, OPEN],
  [CLOSED]: [],
  [CANCELLED]: [],
};

export function assertTransition(from: RequestStatus, to: RequestStatus): void {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new ConflictException(
      `Invalid status transition ${from} -> ${to}. The request is currently ${from}.`,
    );
  }
}
