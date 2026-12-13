import { Inject, Injectable } from '@nestjs/common';
import { BUSINESS_LIMITS, RequestStatus, Role } from '../common/enums.js';
import type { AuthenticatedUser } from '../common/types.js';
import { FIXFLOW_STORE } from '../storage/fixflow-store.contract.js';
import type { FixflowStore } from '../storage/fixflow-store.contract.js';
import type { StatusCount } from '../storage/storage.types.js';

export type StatusCounts = Record<RequestStatus, number>;

export interface TechnicianReportRow {
  technicianId: number;
  fullName: string;
  categoryIds: number[];
  assigned: number;
  inProgress: number;
  currentWorkload: number;
  capacity: number;
  feedbackCount: number;
  /** Rounded to two decimals; null when the technician has no feedback. */
  averageRating: number | null;
}

/** Turns stored counts into an object with every status present (0 when missing). */
function toStatusCounts(rows: StatusCount[]): StatusCounts {
  const counts = Object.fromEntries(
    Object.values(RequestStatus).map((s) => [s, 0]),
  ) as StatusCounts;
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

const total = (counts: StatusCounts) =>
  Object.values(counts).reduce((a, b) => a + b, 0);

export const roundTo2 = (n: number) =>
  Math.round((n + Number.EPSILON) * 100) / 100;

/** Dashboard summaries. Every number is derived from stored data on each call. */
@Injectable()
export class ReportsService {
  constructor(@Inject(FIXFLOW_STORE) private readonly store: FixflowStore) {}

  dashboard(actor: AuthenticatedUser) {
    switch (actor.role) {
      case Role.REQUESTER:
        return this.requesterDashboard(actor);
      case Role.TECHNICIAN:
        return this.technicianDashboard(actor);
      case Role.DISPATCHER:
        return this.dispatcherDashboard();
    }
  }

  private async requesterDashboard(actor: AuthenticatedUser) {
    const byStatus = toStatusCounts(
      await this.store.countRequestsByStatus({ requesterId: actor.id }),
    );
    const active =
      byStatus.OPEN +
      byStatus.ASSIGNED +
      byStatus.IN_PROGRESS +
      byStatus.RESOLVED;
    return {
      role: Role.REQUESTER,
      totalRequests: total(byStatus),
      byStatus,
      activeRequests: active,
      activeRequestLimit: BUSINESS_LIMITS.MAX_ACTIVE_REQUESTS_PER_REQUESTER,
    };
  }

  private async technicianDashboard(actor: AuthenticatedUser) {
    const byStatus = toStatusCounts(
      await this.store.countRequestsByStatus({
        assignedTechnicianId: actor.id,
      }),
    );
    const workload = await this.store.countActiveJobsForTechnician(actor.id);
    return {
      role: Role.TECHNICIAN,
      totalAssignedJobs: total(byStatus),
      byStatus,
      currentWorkload: workload,
      capacity: BUSINESS_LIMITS.MAX_ACTIVE_JOBS_PER_TECHNICIAN,
      availableSlots: Math.max(
        0,
        BUSINESS_LIMITS.MAX_ACTIVE_JOBS_PER_TECHNICIAN - workload,
      ),
    };
  }

  private async dispatcherDashboard() {
    const [
      statusRows,
      categoryRows,
      categories,
      technicians,
      jobRows,
      feedbackRows,
    ] = await Promise.all([
      this.store.countRequestsByStatus({}),
      this.store.countRequestsByCategory(),
      this.store.listCategories(true),
      this.store.listUsers(Role.TECHNICIAN),
      this.store.countJobsByTechnicianAndStatus(),
      this.store.feedbackStatsByTechnician(),
    ]);

    const byStatus = toStatusCounts(statusRows);
    const categoryCount = new Map(
      categoryRows.map((r) => [r.categoryId, r.count]),
    );
    const byCategory = categories.map((c) => ({
      categoryId: c.id,
      name: c.name,
      active: c.active,
      count: categoryCount.get(c.id) ?? 0,
    }));

    const technicianReport: TechnicianReportRow[] = technicians.map((t) => {
      const count = (status: RequestStatus) =>
        jobRows.find((r) => r.technicianId === t.id && r.status === status)
          ?.count ?? 0;
      const stats = feedbackRows.find((f) => f.technicianId === t.id);
      const assigned = count(RequestStatus.ASSIGNED);
      const inProgress = count(RequestStatus.IN_PROGRESS);
      return {
        technicianId: t.id,
        fullName: t.fullName,
        categoryIds: t.categoryIds,
        assigned,
        inProgress,
        currentWorkload: assigned + inProgress,
        capacity: BUSINESS_LIMITS.MAX_ACTIVE_JOBS_PER_TECHNICIAN,
        feedbackCount: stats?.feedbackCount ?? 0,
        averageRating:
          stats && stats.feedbackCount > 0
            ? roundTo2(stats.averageRating)
            : null,
      };
    });

    return {
      role: Role.DISPATCHER,
      totalRequests: total(byStatus),
      byStatus,
      byCategory,
      technicians: technicianReport,
    };
  }
}
