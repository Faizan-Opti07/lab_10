import { RequestStatus, Role } from '../common/enums.js';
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

/**
 * Custom injection token for the FixFlow storage provider.
 * Business services depend on this token + the typed contract below,
 * never on a concrete storage class.
 */
export const FIXFLOW_STORE = Symbol('FIXFLOW_STORE');

/**
 * Data-access operations. Every method is async so that an in-memory
 * implementation and a database implementation (Assignment 3) are interchangeable.
 * Methods return copies; callers cannot mutate stored state by reference.
 */
export interface FixflowRepository {
  // Users
  createUser(input: NewUser): Promise<UserRecord>;
  findUserById(id: number): Promise<UserRecord | null>;
  findUserByEmail(normalizedEmail: string): Promise<UserRecord | null>;
  listUsers(role?: Role): Promise<UserRecord[]>;

  // Categories
  createCategory(input: NewCategory): Promise<CategoryRecord>;
  updateCategory(
    id: number,
    patch: CategoryPatch,
  ): Promise<CategoryRecord | null>;
  findCategoryById(id: number): Promise<CategoryRecord | null>;
  /** Case-insensitive lookup by name. */
  findCategoryByName(name: string): Promise<CategoryRecord | null>;
  listCategories(includeInactive: boolean): Promise<CategoryRecord[]>;

  // Service requests
  createRequest(input: NewServiceRequest): Promise<ServiceRequestRecord>;
  findRequestById(id: number): Promise<ServiceRequestRecord | null>;
  /**
   * Updates a request. When `expectedStatus` is given the update only happens if the
   * stored status still equals it (compare-and-set); otherwise `null` is returned.
   */
  updateRequest(
    id: number,
    patch: ServiceRequestPatch,
    expectedStatus?: RequestStatus,
  ): Promise<ServiceRequestRecord | null>;
  /** Scoped + filtered search, sorted newest first (createdAt DESC, id DESC). */
  searchRequests(
    criteria: RequestSearchCriteria,
  ): Promise<PageResult<ServiceRequestRecord>>;
  countActiveRequestsForRequester(requesterId: number): Promise<number>;
  countActiveJobsForTechnician(technicianId: number): Promise<number>;
  countRequestsByStatus(scope: RequestScope): Promise<StatusCount[]>;
  countRequestsByCategory(): Promise<CategoryCount[]>;
  countJobsByTechnicianAndStatus(): Promise<TechnicianStatusCount[]>;

  // Assignments
  createAssignment(input: NewAssignment): Promise<AssignmentRecord>;
  findCurrentAssignment(requestId: number): Promise<AssignmentRecord | null>;
  releaseAssignment(
    assignmentId: number,
    reason: string,
  ): Promise<AssignmentRecord | null>;
  listAssignments(requestId: number): Promise<AssignmentRecord[]>;

  // Status history (append-only)
  appendHistory(input: NewStatusHistory): Promise<StatusHistoryRecord>;
  /** Chronological (oldest first). */
  listHistory(requestId: number): Promise<StatusHistoryRecord[]>;

  // Feedback
  createFeedback(input: NewFeedback): Promise<FeedbackRecord>;
  findFeedbackByRequestId(requestId: number): Promise<FeedbackRecord | null>;
  feedbackStatsByTechnician(): Promise<TechnicianFeedbackStats[]>;
}

export interface FixflowStore extends FixflowRepository {
  /** Human-readable name of the implementation (e.g. "in-memory"). */
  readonly driver: string;
  /**
   * Runs `work` as one indivisible unit: no other transaction interleaves with it,
   * and if `work` throws, every change it made is rolled back.
   */
  transaction<T>(work: (repo: FixflowRepository) => Promise<T>): Promise<T>;
  /** Deletes all data and restarts ID sequences (used by the seed command). */
  reset(): Promise<void>;
}
