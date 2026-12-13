import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '../common/enums.js';
import type { AuthenticatedUser } from '../common/types.js';
import type {
  RequestScope,
  ServiceRequestRecord,
} from '../storage/storage.types.js';

/**
 * Record-level authorization. A valid role is not enough: requesters only reach their
 * own requests, technicians only the requests assigned to them, dispatchers all requests.
 * An existing record the caller may not touch always yields 403.
 */
@Injectable()
export class RequestAccessPolicy {
  /** Scope applied to list/search queries *before* totals and pagination are computed. */
  scopeFor(actor: AuthenticatedUser): RequestScope {
    switch (actor.role) {
      case Role.REQUESTER:
        return { requesterId: actor.id };
      case Role.TECHNICIAN:
        return { assignedTechnicianId: actor.id };
      case Role.DISPATCHER:
        return {};
    }
  }

  canView(actor: AuthenticatedUser, request: ServiceRequestRecord): boolean {
    switch (actor.role) {
      case Role.REQUESTER:
        return request.requesterId === actor.id;
      case Role.TECHNICIAN:
        return request.assignedTechnicianId === actor.id;
      case Role.DISPATCHER:
        return true;
    }
  }

  assertCanView(actor: AuthenticatedUser, request: ServiceRequestRecord): void {
    if (!this.canView(actor, request)) {
      throw new ForbiddenException('You do not have access to this request');
    }
  }

  assertOwner(actor: AuthenticatedUser, request: ServiceRequestRecord): void {
    if (actor.role !== Role.REQUESTER || request.requesterId !== actor.id) {
      throw new ForbiddenException(
        'Only the requester who created this request can do this',
      );
    }
  }

  assertAssignedTechnician(
    actor: AuthenticatedUser,
    request: ServiceRequestRecord,
  ): void {
    if (
      actor.role !== Role.TECHNICIAN ||
      request.assignedTechnicianId !== actor.id
    ) {
      throw new ForbiddenException(
        'Only the technician assigned to this request can do this',
      );
    }
  }
}
