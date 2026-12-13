import { Priority, RequestStatus, Role } from '../common/enums.js';

export interface UserRecord {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: Role;
  /** Category IDs a technician supports. Empty for other roles. */
  categoryIds: number[];
  createdAt: Date;
  updatedAt: Date;
}
export type NewUser = Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>;

export interface CategoryRecord {
  id: number;
  name: string;
  description: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export type NewCategory = Pick<
  CategoryRecord,
  'name' | 'description' | 'active'
>;
export type CategoryPatch = Partial<NewCategory>;

export interface ServiceRequestRecord {
  id: number;
  title: string;
  description: string;
  categoryId: number;
  building: string;
  room: string;
  priority: Priority;
  status: RequestStatus;
  requesterId: number;
  assignedTechnicianId: number | null;
  /** Technician who completed the latest successful repair (used for feedback attribution). */
  resolvedByTechnicianId: number | null;
  resolutionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}
export type NewServiceRequest = Pick<
  ServiceRequestRecord,
  | 'title'
  | 'description'
  | 'categoryId'
  | 'building'
  | 'room'
  | 'priority'
  | 'requesterId'
>;
export type ServiceRequestPatch = Partial<
  Pick<
    ServiceRequestRecord,
    | 'title'
    | 'description'
    | 'categoryId'
    | 'building'
    | 'room'
    | 'priority'
    | 'status'
    | 'assignedTechnicianId'
    | 'resolvedByTechnicianId'
    | 'resolutionNote'
  >
>;

export interface AssignmentRecord {
  id: number;
  requestId: number;
  technicianId: number;
  assignedById: number;
  assignedAt: Date;
  /** Set when the assignment is cleared (for example on reopen). */
  releasedAt: Date | null;
  releaseReason: string | null;
}
export type NewAssignment = Pick<
  AssignmentRecord,
  'requestId' | 'technicianId' | 'assignedById'
>;

export interface StatusHistoryRecord {
  id: number;
  requestId: number;
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus;
  actorId: number;
  note: string | null;
  createdAt: Date;
}
export type NewStatusHistory = Omit<StatusHistoryRecord, 'id' | 'createdAt'>;

export interface FeedbackRecord {
  id: number;
  requestId: number;
  requesterId: number;
  technicianId: number | null;
  rating: number;
  comment: string | null;
  createdAt: Date;
}
export type NewFeedback = Omit<FeedbackRecord, 'id' | 'createdAt'>;

export interface RequestSearchCriteria {
  /** Scope: only requests owned by this requester. */
  requesterId?: number;
  /** Scope: only requests currently assigned to this technician. */
  assignedTechnicianId?: number;
  search?: string;
  categoryId?: number;
  status?: RequestStatus;
  priority?: Priority;
  page: number;
  limit: number;
}

export interface RequestScope {
  requesterId?: number;
  assignedTechnicianId?: number;
}

export interface PageResult<T> {
  items: T[];
  total: number;
}

export interface StatusCount {
  status: RequestStatus;
  count: number;
}
export interface CategoryCount {
  categoryId: number;
  count: number;
}
export interface TechnicianStatusCount {
  technicianId: number;
  status: RequestStatus;
  count: number;
}
export interface TechnicianFeedbackStats {
  technicianId: number;
  feedbackCount: number;
  /** Raw (unrounded) mean rating. */
  averageRating: number;
}
