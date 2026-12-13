import { Injectable } from '@nestjs/common';
import {
  ACTIVE_REQUEST_STATUSES,
  RequestStatus,
  Role,
  TECHNICIAN_WORKLOAD_STATUSES,
} from '../common/enums.js';
import type {
  FixflowRepository,
  FixflowStore,
} from './fixflow-store.contract.js';
import type {
  AssignmentRecord,
  CategoryCount,
  CategoryPatch,
  CategoryRecord,
  FeedbackRecord,
  NewAssignment,
  NewCategory,
  NewFeedback,
  NewServiceRequest,
  NewStatusHistory,
  NewUser,
  PageResult,
  RequestScope,
  RequestSearchCriteria,
  ServiceRequestPatch,
  ServiceRequestRecord,
  StatusCount,
  StatusHistoryRecord,
  TechnicianFeedbackStats,
  TechnicianStatusCount,
  UserRecord,
} from './storage.types.js';

interface Sequences {
  user: number;
  category: number;
  request: number;
  assignment: number;
  history: number;
  feedback: number;
}

interface StoreState {
  sequences: Sequences;
  users: Map<number, UserRecord>;
  categories: Map<number, CategoryRecord>;
  requests: Map<number, ServiceRequestRecord>;
  assignments: Map<number, AssignmentRecord>;
  history: Map<number, StatusHistoryRecord>;
  feedback: Map<number, FeedbackRecord>;
}

function emptyState(): StoreState {
  return {
    sequences: {
      user: 0,
      category: 0,
      request: 0,
      assignment: 0,
      history: 0,
      feedback: 0,
    },
    users: new Map(),
    categories: new Map(),
    requests: new Map(),
    assignments: new Map(),
    history: new Map(),
    feedback: new Map(),
  };
}

/** Records leave the store as deep copies so callers can never mutate stored state. */
const copy = <T>(value: T): T => structuredClone(value);

/**
 * In-memory implementation of the FixFlow storage contract.
 *
 * Concurrency strategy: `transaction()` runs work items one at a time through a
 * promise queue (a mutex), so a check-then-write sequence such as
 * "count active jobs, then assign" is indivisible in this single-process demo.
 * A snapshot taken before each transaction is restored if the work throws, so a
 * failed action leaves requests, assignments and history unchanged.
 * Data lives only in process memory and resets on every restart.
 */
@Injectable()
export class InMemoryFixflowStore implements FixflowStore {
  readonly driver: string = 'in-memory';

  private state: StoreState = emptyState();
  private queue: Promise<unknown> = Promise.resolve();

  transaction<T>(work: (repo: FixflowRepository) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const snapshot = structuredClone(this.state);
      try {
        return await work(this);
      } catch (error) {
        this.state = snapshot; // roll back every change made by this unit of work
        throw error;
      }
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  reset(): Promise<void> {
    return this.transaction(async () => {
      this.state = emptyState();
    });
  }

  private nextId(entity: keyof Sequences): number {
    this.state.sequences[entity] += 1;
    return this.state.sequences[entity];
  }

  // ---------- Users ----------
  async createUser(input: NewUser): Promise<UserRecord> {
    const now = new Date();
    const user: UserRecord = {
      ...copy(input),
      id: this.nextId('user'),
      createdAt: now,
      updatedAt: now,
    };
    this.state.users.set(user.id, user);
    return copy(user);
  }

  async findUserById(id: number): Promise<UserRecord | null> {
    const user = this.state.users.get(id);
    return user ? copy(user) : null;
  }

  async findUserByEmail(normalizedEmail: string): Promise<UserRecord | null> {
    for (const user of this.state.users.values()) {
      if (user.email === normalizedEmail) return copy(user);
    }
    return null;
  }

  async listUsers(role?: Role): Promise<UserRecord[]> {
    return [...this.state.users.values()]
      .filter((u) => role === undefined || u.role === role)
      .sort((a, b) => a.id - b.id)
      .map(copy);
  }

  // ---------- Categories ----------
  async createCategory(input: NewCategory): Promise<CategoryRecord> {
    const now = new Date();
    const category: CategoryRecord = {
      ...input,
      id: this.nextId('category'),
      createdAt: now,
      updatedAt: now,
    };
    this.state.categories.set(category.id, category);
    return copy(category);
  }

  async updateCategory(
    id: number,
    patch: CategoryPatch,
  ): Promise<CategoryRecord | null> {
    const existing = this.state.categories.get(id);
    if (!existing) return null;
    const updated: CategoryRecord = {
      ...existing,
      ...definedOnly(patch),
      updatedAt: new Date(),
    };
    this.state.categories.set(id, updated);
    return copy(updated);
  }

  async findCategoryById(id: number): Promise<CategoryRecord | null> {
    const category = this.state.categories.get(id);
    return category ? copy(category) : null;
  }

  async findCategoryByName(name: string): Promise<CategoryRecord | null> {
    const wanted = name.toLowerCase();
    for (const category of this.state.categories.values()) {
      if (category.name.toLowerCase() === wanted) return copy(category);
    }
    return null;
  }

  async listCategories(includeInactive: boolean): Promise<CategoryRecord[]> {
    return [...this.state.categories.values()]
      .filter((c) => includeInactive || c.active)
      .sort((a, b) => a.id - b.id)
      .map(copy);
  }

  // ---------- Service requests ----------
  async createRequest(input: NewServiceRequest): Promise<ServiceRequestRecord> {
    const now = new Date();
    const request: ServiceRequestRecord = {
      ...input,
      id: this.nextId('request'),
      status: RequestStatus.OPEN,
      assignedTechnicianId: null,
      resolvedByTechnicianId: null,
      resolutionNote: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.requests.set(request.id, request);
    return copy(request);
  }

  async findRequestById(id: number): Promise<ServiceRequestRecord | null> {
    const request = this.state.requests.get(id);
    return request ? copy(request) : null;
  }

  async updateRequest(
    id: number,
    patch: ServiceRequestPatch,
    expectedStatus?: RequestStatus,
  ): Promise<ServiceRequestRecord | null> {
    const existing = this.state.requests.get(id);
    if (!existing) return null;
    if (expectedStatus !== undefined && existing.status !== expectedStatus)
      return null;
    const updated: ServiceRequestRecord = {
      ...existing,
      ...definedOnly(patch),
      updatedAt: new Date(),
    };
    this.state.requests.set(id, updated);
    return copy(updated);
  }

  async searchRequests(
    criteria: RequestSearchCriteria,
  ): Promise<PageResult<ServiceRequestRecord>> {
    const search = criteria.search?.toLowerCase();
    const matches = [...this.state.requests.values()]
      .filter(
        (r) =>
          criteria.requesterId === undefined ||
          r.requesterId === criteria.requesterId,
      )
      .filter(
        (r) =>
          criteria.assignedTechnicianId === undefined ||
          r.assignedTechnicianId === criteria.assignedTechnicianId,
      )
      .filter(
        (r) => search === undefined || r.title.toLowerCase().includes(search),
      )
      .filter(
        (r) =>
          criteria.categoryId === undefined ||
          r.categoryId === criteria.categoryId,
      )
      .filter(
        (r) => criteria.status === undefined || r.status === criteria.status,
      )
      .filter(
        (r) =>
          criteria.priority === undefined || r.priority === criteria.priority,
      )
      .sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id,
      );

    const start = (criteria.page - 1) * criteria.limit;
    return {
      items: matches.slice(start, start + criteria.limit).map(copy),
      total: matches.length,
    };
  }

  async countActiveRequestsForRequester(requesterId: number): Promise<number> {
    return [...this.state.requests.values()].filter(
      (r) =>
        r.requesterId === requesterId &&
        ACTIVE_REQUEST_STATUSES.includes(r.status),
    ).length;
  }

  async countActiveJobsForTechnician(technicianId: number): Promise<number> {
    return [...this.state.requests.values()].filter(
      (r) =>
        r.assignedTechnicianId === technicianId &&
        TECHNICIAN_WORKLOAD_STATUSES.includes(r.status),
    ).length;
  }

  async countRequestsByStatus(scope: RequestScope): Promise<StatusCount[]> {
    const counts = new Map<RequestStatus, number>();
    for (const r of this.state.requests.values()) {
      if (
        scope.requesterId !== undefined &&
        r.requesterId !== scope.requesterId
      )
        continue;
      if (
        scope.assignedTechnicianId !== undefined &&
        r.assignedTechnicianId !== scope.assignedTechnicianId
      )
        continue;
      counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
    }
    return [...counts.entries()].map(([status, count]) => ({ status, count }));
  }

  async countRequestsByCategory(): Promise<CategoryCount[]> {
    const counts = new Map<number, number>();
    for (const r of this.state.requests.values()) {
      counts.set(r.categoryId, (counts.get(r.categoryId) ?? 0) + 1);
    }
    return [...counts.entries()].map(([categoryId, count]) => ({
      categoryId,
      count,
    }));
  }

  async countJobsByTechnicianAndStatus(): Promise<TechnicianStatusCount[]> {
    const counts = new Map<string, TechnicianStatusCount>();
    for (const r of this.state.requests.values()) {
      if (r.assignedTechnicianId === null) continue;
      const key = `${r.assignedTechnicianId}:${r.status}`;
      const entry = counts.get(key) ?? {
        technicianId: r.assignedTechnicianId,
        status: r.status,
        count: 0,
      };
      entry.count += 1;
      counts.set(key, entry);
    }
    return [...counts.values()];
  }

  // ---------- Assignments ----------
  async createAssignment(input: NewAssignment): Promise<AssignmentRecord> {
    const assignment: AssignmentRecord = {
      ...input,
      id: this.nextId('assignment'),
      assignedAt: new Date(),
      releasedAt: null,
      releaseReason: null,
    };
    this.state.assignments.set(assignment.id, assignment);
    return copy(assignment);
  }

  async findCurrentAssignment(
    requestId: number,
  ): Promise<AssignmentRecord | null> {
    for (const a of this.state.assignments.values()) {
      if (a.requestId === requestId && a.releasedAt === null) return copy(a);
    }
    return null;
  }

  async releaseAssignment(
    assignmentId: number,
    reason: string,
  ): Promise<AssignmentRecord | null> {
    const existing = this.state.assignments.get(assignmentId);
    if (!existing || existing.releasedAt !== null) return null;
    const released: AssignmentRecord = {
      ...existing,
      releasedAt: new Date(),
      releaseReason: reason,
    };
    this.state.assignments.set(assignmentId, released);
    return copy(released);
  }

  async listAssignments(requestId: number): Promise<AssignmentRecord[]> {
    return [...this.state.assignments.values()]
      .filter((a) => a.requestId === requestId)
      .sort((a, b) => a.id - b.id)
      .map(copy);
  }

  // ---------- History ----------
  async appendHistory(input: NewStatusHistory): Promise<StatusHistoryRecord> {
    const entry: StatusHistoryRecord = {
      ...input,
      id: this.nextId('history'),
      createdAt: new Date(),
    };
    this.state.history.set(entry.id, entry);
    return copy(entry);
  }

  async listHistory(requestId: number): Promise<StatusHistoryRecord[]> {
    return [...this.state.history.values()]
      .filter((h) => h.requestId === requestId)
      .sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id,
      )
      .map(copy);
  }

  // ---------- Feedback ----------
  async createFeedback(input: NewFeedback): Promise<FeedbackRecord> {
    const feedback: FeedbackRecord = {
      ...input,
      id: this.nextId('feedback'),
      createdAt: new Date(),
    };
    this.state.feedback.set(feedback.id, feedback);
    return copy(feedback);
  }

  async findFeedbackByRequestId(
    requestId: number,
  ): Promise<FeedbackRecord | null> {
    for (const f of this.state.feedback.values()) {
      if (f.requestId === requestId) return copy(f);
    }
    return null;
  }

  async feedbackStatsByTechnician(): Promise<TechnicianFeedbackStats[]> {
    const totals = new Map<number, { sum: number; count: number }>();
    for (const f of this.state.feedback.values()) {
      if (f.technicianId === null) continue;
      const t = totals.get(f.technicianId) ?? { sum: 0, count: 0 };
      t.sum += f.rating;
      t.count += 1;
      totals.set(f.technicianId, t);
    }
    return [...totals.entries()].map(([technicianId, t]) => ({
      technicianId,
      feedbackCount: t.count,
      averageRating: t.sum / t.count,
    }));
  }
}

/** Drops keys whose value is `undefined` so a patch never erases fields by accident. */
function definedOnly<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}
