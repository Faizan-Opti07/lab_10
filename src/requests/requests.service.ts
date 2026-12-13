import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BUSINESS_LIMITS, RequestStatus, Role } from '../common/enums.js';
import type { AuthenticatedUser } from '../common/types.js';
import { FIXFLOW_STORE } from '../storage/fixflow-store.contract.js';
import type {
  FixflowRepository,
  FixflowStore,
} from '../storage/fixflow-store.contract.js';
import type {
  AssignmentRecord,
  FeedbackRecord,
  ServiceRequestPatch,
  ServiceRequestRecord,
  StatusHistoryRecord,
} from '../storage/storage.types.js';
import { RequestAccessPolicy } from './request-access.policy.js';
import {
  CreateRequestDto,
  FeedbackDto,
  ListRequestsQueryDto,
  ReopenRequestDto,
  ResolveRequestDto,
  UpdateRequestDto,
} from './requests.dto.js';
import { assertTransition } from './status-transitions.js';

const { OPEN, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED, CANCELLED } =
  RequestStatus;

export interface AssignmentView extends AssignmentRecord {
  technicianName: string | null;
}

export interface RequestDetails {
  request: ServiceRequestRecord;
  category: { id: number; name: string; active: boolean } | null;
  requester: { id: number; fullName: string } | null;
  /** Current assignment (null when OPEN, e.g. after a reopen). */
  assignment: AssignmentView | null;
  /** Every assignment ever made, including released ones. */
  assignmentHistory: AssignmentView[];
  /** Chronological status history, starting with the creation event. */
  history: StatusHistoryRecord[];
  feedback: FeedbackRecord | null;
}

export interface RequestListResult {
  items: ServiceRequestRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

/**
 * All service-request business rules live here.
 * Every state-changing method runs inside `store.transaction(...)`, which makes the
 * "check, then write" sequence indivisible and rolls back on any thrown error.
 * The caller's identity always comes from `actor` (the verified JWT user).
 */
@Injectable()
export class RequestsService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixflowStore,
    private readonly access: RequestAccessPolicy,
  ) {}

  // ---------------- Queries ----------------

  async list(
    actor: AuthenticatedUser,
    query: ListRequestsQueryDto,
  ): Promise<RequestListResult> {
    const { items, total } = await this.store.searchRequests({
      ...this.access.scopeFor(actor), // scope first, so totals/pages only count permitted rows
      search: query.search ? query.search : undefined,
      categoryId: query.categoryId,
      status: query.status,
      priority: query.priority,
      page: query.page,
      limit: query.limit,
    });
    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems: total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getDetails(
    actor: AuthenticatedUser,
    id: number,
  ): Promise<RequestDetails> {
    const request = await this.store.findRequestById(id);
    if (!request) throw new NotFoundException(`Request ${id} not found`);
    this.access.assertCanView(actor, request);
    return this.buildDetails(request);
  }

  // ---------------- Requester actions ----------------

  async create(
    actor: AuthenticatedUser,
    dto: CreateRequestDto,
  ): Promise<RequestDetails> {
    const created = await this.store.transaction(async (repo) => {
      await this.assertCategoryAcceptsRequests(repo, dto.categoryId);
      await this.assertActiveLimit(repo, actor.id);
      const request = await repo.createRequest({
        title: dto.title,
        description: dto.description,
        categoryId: dto.categoryId,
        building: dto.building,
        room: dto.room,
        priority: dto.priority,
        requesterId: actor.id,
      });
      await repo.appendHistory({
        requestId: request.id,
        fromStatus: null,
        toStatus: OPEN,
        actorId: actor.id,
        note: 'Request created',
      });
      return request;
    });
    return this.buildDetails(created);
  }

  async update(
    actor: AuthenticatedUser,
    id: number,
    dto: UpdateRequestDto,
  ): Promise<RequestDetails> {
    const updated = await this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      this.access.assertOwner(actor, request);
      if (request.status !== OPEN) {
        throw new ConflictException(
          `Only OPEN requests can be edited; this request is ${request.status}`,
        );
      }
      if (
        dto.categoryId !== undefined &&
        dto.categoryId !== request.categoryId
      ) {
        await this.assertCategoryAcceptsRequests(repo, dto.categoryId);
      }
      // Only the submitted fields; owner, status, assignment and history are never touched.
      const patch: ServiceRequestPatch = {
        title: dto.title,
        description: dto.description,
        categoryId: dto.categoryId,
        building: dto.building,
        room: dto.room,
        priority: dto.priority,
      };
      const result = await repo.updateRequest(id, patch, OPEN);
      if (!result)
        throw new ConflictException(
          'Request was changed by another operation; reload and retry',
        );
      return result;
    });
    return this.buildDetails(updated);
  }

  async cancel(actor: AuthenticatedUser, id: number): Promise<RequestDetails> {
    const updated = await this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      this.access.assertOwner(actor, request);
      return this.changeStatus(
        repo,
        request,
        CANCELLED,
        actor.id,
        {},
        'Cancelled by requester',
      );
    });
    return this.buildDetails(updated);
  }

  async close(actor: AuthenticatedUser, id: number): Promise<RequestDetails> {
    const updated = await this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      this.access.assertOwner(actor, request);
      return this.changeStatus(
        repo,
        request,
        CLOSED,
        actor.id,
        {},
        'Requester confirmed completion',
      );
    });
    return this.buildDetails(updated);
  }

  async reopen(
    actor: AuthenticatedUser,
    id: number,
    dto: ReopenRequestDto,
  ): Promise<RequestDetails> {
    const updated = await this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      this.access.assertOwner(actor, request);
      assertTransition(request.status, OPEN);
      // The limit also applies to reopen: this RESOLVED request is itself active, so the
      // reopen is rejected when the owner already has the maximum number of active requests.
      await this.assertActiveLimit(repo, actor.id);

      const current = await repo.findCurrentAssignment(id);
      if (current)
        await repo.releaseAssignment(current.id, `Reopened: ${dto.reason}`);

      return this.changeStatus(
        repo,
        request,
        OPEN,
        actor.id,
        {
          assignedTechnicianId: null,
          resolvedByTechnicianId: null,
          resolutionNote: null,
        },
        dto.reason,
      );
    });
    return this.buildDetails(updated);
  }

  async submitFeedback(
    actor: AuthenticatedUser,
    id: number,
    dto: FeedbackDto,
  ): Promise<FeedbackRecord> {
    return this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      this.access.assertOwner(actor, request);
      if (request.status !== CLOSED) {
        throw new ConflictException(
          `Feedback is only allowed for CLOSED requests; this request is ${request.status}`,
        );
      }
      if (await repo.findFeedbackByRequestId(id)) {
        throw new ConflictException(
          'Feedback has already been submitted for this request',
        );
      }
      return repo.createFeedback({
        requestId: id,
        requesterId: actor.id,
        // Attributed to the technician who completed the final successful repair.
        technicianId: request.resolvedByTechnicianId,
        rating: dto.rating,
        comment: dto.comment ? dto.comment : null,
      });
    });
  }

  // ---------------- Dispatcher action ----------------

  async assign(
    actor: AuthenticatedUser,
    id: number,
    technicianId: number,
  ): Promise<RequestDetails> {
    const updated = await this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      assertTransition(request.status, ASSIGNED);

      const technician = await repo.findUserById(technicianId);
      if (!technician)
        throw new NotFoundException(`Technician ${technicianId} not found`);
      if (technician.role !== Role.TECHNICIAN) {
        throw new BadRequestException(
          `User ${technicianId} is not a technician`,
        );
      }
      if (!technician.categoryIds.includes(request.categoryId)) {
        throw new ConflictException(
          `Technician ${technicianId} does not support category ${request.categoryId}`,
        );
      }
      const workload = await repo.countActiveJobsForTechnician(technicianId);
      if (workload >= BUSINESS_LIMITS.MAX_ACTIVE_JOBS_PER_TECHNICIAN) {
        throw new ConflictException(
          `Technician ${technicianId} already has ${workload} ASSIGNED/IN_PROGRESS jobs (maximum ${BUSINESS_LIMITS.MAX_ACTIVE_JOBS_PER_TECHNICIAN})`,
        );
      }

      await repo.createAssignment({
        requestId: id,
        technicianId,
        assignedById: actor.id,
      });
      return this.changeStatus(
        repo,
        request,
        ASSIGNED,
        actor.id,
        { assignedTechnicianId: technicianId },
        `Assigned to technician #${technicianId} (${technician.fullName})`,
      );
    });
    return this.buildDetails(updated);
  }

  // ---------------- Technician actions ----------------

  async start(actor: AuthenticatedUser, id: number): Promise<RequestDetails> {
    const updated = await this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      this.access.assertAssignedTechnician(actor, request);
      return this.changeStatus(
        repo,
        request,
        IN_PROGRESS,
        actor.id,
        {},
        'Work started',
      );
    });
    return this.buildDetails(updated);
  }

  async resolve(
    actor: AuthenticatedUser,
    id: number,
    dto: ResolveRequestDto,
  ): Promise<RequestDetails> {
    const updated = await this.store.transaction(async (repo) => {
      const request = await this.load(repo, id);
      this.access.assertAssignedTechnician(actor, request);
      return this.changeStatus(
        repo,
        request,
        RESOLVED,
        actor.id,
        {
          resolvedByTechnicianId: actor.id,
          resolutionNote: dto.resolutionNote,
        },
        dto.resolutionNote,
      );
    });
    return this.buildDetails(updated);
  }

  // ---------------- Helpers ----------------

  private async load(
    repo: FixflowRepository,
    id: number,
  ): Promise<ServiceRequestRecord> {
    const request = await repo.findRequestById(id);
    if (!request) throw new NotFoundException(`Request ${id} not found`);
    return request;
  }

  /**
   * Validates the transition, updates with compare-and-set on the old status and writes
   * one history entry (old status, new status, actor, timestamp, note).
   */
  private async changeStatus(
    repo: FixflowRepository,
    request: ServiceRequestRecord,
    to: RequestStatus,
    actorId: number,
    patch: ServiceRequestPatch,
    note: string | null,
  ): Promise<ServiceRequestRecord> {
    assertTransition(request.status, to);
    const updated = await repo.updateRequest(
      request.id,
      { ...patch, status: to },
      request.status,
    );
    if (!updated) {
      throw new ConflictException(
        'Request status was changed by another operation; reload and retry',
      );
    }
    await repo.appendHistory({
      requestId: request.id,
      fromStatus: request.status,
      toStatus: to,
      actorId,
      note,
    });
    return updated;
  }

  private async assertCategoryAcceptsRequests(
    repo: FixflowRepository,
    categoryId: number,
  ): Promise<void> {
    const category = await repo.findCategoryById(categoryId);
    if (!category)
      throw new NotFoundException(`Category ${categoryId} not found`);
    if (!category.active) {
      throw new BadRequestException(
        `Category ${categoryId} is inactive and does not accept new requests`,
      );
    }
  }

  private async assertActiveLimit(
    repo: FixflowRepository,
    requesterId: number,
  ): Promise<void> {
    const active = await repo.countActiveRequestsForRequester(requesterId);
    if (active >= BUSINESS_LIMITS.MAX_ACTIVE_REQUESTS_PER_REQUESTER) {
      throw new ConflictException(
        `Active request limit reached: you already have ${active} active requests (maximum ${BUSINESS_LIMITS.MAX_ACTIVE_REQUESTS_PER_REQUESTER})`,
      );
    }
  }

  private async buildDetails(
    request: ServiceRequestRecord,
  ): Promise<RequestDetails> {
    const [category, requester, assignments, history, feedback] =
      await Promise.all([
        this.store.findCategoryById(request.categoryId),
        this.store.findUserById(request.requesterId),
        this.store.listAssignments(request.id),
        this.store.listHistory(request.id),
        this.store.findFeedbackByRequestId(request.id),
      ]);

    const names = new Map<number, string>();
    for (const a of assignments) {
      if (!names.has(a.technicianId)) {
        names.set(
          a.technicianId,
          (await this.store.findUserById(a.technicianId))?.fullName ?? '',
        );
      }
    }
    const views: AssignmentView[] = assignments.map((a) => ({
      ...a,
      technicianName: names.get(a.technicianId) || null,
    }));

    return {
      request,
      category: category
        ? { id: category.id, name: category.name, active: category.active }
        : null,
      requester: requester
        ? { id: requester.id, fullName: requester.fullName }
        : null,
      assignment: views.find((a) => a.releasedAt === null) ?? null,
      assignmentHistory: views,
      history,
      feedback,
    };
  }
}
