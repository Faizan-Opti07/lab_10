export enum Role {
  REQUESTER = 'REQUESTER',
  TECHNICIAN = 'TECHNICIAN',
  DISPATCHER = 'DISPATCHER',
}

export enum RequestStatus {
  OPEN = 'OPEN',
  ASSIGNED = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
}

export enum Priority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

/** Statuses that count as "active" for the requester limit (anything not CLOSED/CANCELLED). */
export const ACTIVE_REQUEST_STATUSES: readonly RequestStatus[] = [
  RequestStatus.OPEN,
  RequestStatus.ASSIGNED,
  RequestStatus.IN_PROGRESS,
  RequestStatus.RESOLVED,
];

/** Statuses that count towards a technician's current workload. */
export const TECHNICIAN_WORKLOAD_STATUSES: readonly RequestStatus[] = [
  RequestStatus.ASSIGNED,
  RequestStatus.IN_PROGRESS,
];

export const BUSINESS_LIMITS = {
  MAX_ACTIVE_REQUESTS_PER_REQUESTER: 5,
  MAX_ACTIVE_JOBS_PER_TECHNICIAN: 3,
} as const;

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 50,
} as const;
