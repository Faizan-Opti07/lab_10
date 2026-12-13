import { Inject, Injectable, Logger } from '@nestjs/common';
import { CategoriesService } from '../categories/categories.service.js';
import type { AuthenticatedUser } from '../common/types.js';
import { RequestsService } from '../requests/requests.service.js';
import { FIXFLOW_STORE } from '../storage/fixflow-store.contract.js';
import type { FixflowStore } from '../storage/fixflow-store.contract.js';
import { PublicUser, UsersService } from '../users/users.service.js';
import {
  SEED_CATEGORIES,
  SEED_PASSWORD,
  SEED_REQUESTS,
  SEED_USERS,
  SeedUserKey,
} from './seed.data.js';

export interface SeedSummary {
  driver: string;
  categories: number;
  users: { email: string; role: string; id: number }[];
  requests: number;
  password: string;
}

/** Resets storage and loads the same demonstration data every time (reproducible). */
@Injectable()
export class SeedService {
  private readonly logger = new Logger('Seed');

  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixflowStore,
    private readonly users: UsersService,
    private readonly categories: CategoriesService,
    private readonly requests: RequestsService,
  ) {}

  async run(): Promise<SeedSummary> {
    await this.store.reset();

    const categoryIds = new Map<string, number>();
    for (const c of SEED_CATEGORIES) {
      const created = await this.categories.create({
        name: c.name,
        description: c.description,
        active: true,
      });
      categoryIds.set(c.name, created.id);
    }

    const accounts = new Map<SeedUserKey, PublicUser>();
    for (const u of SEED_USERS) {
      const created = await this.users.createAccount({
        fullName: u.fullName,
        email: u.email,
        password: SEED_PASSWORD,
        role: u.role,
        categoryIds: u.categories.map((name) => categoryIds.get(name)!),
      });
      accounts.set(u.key, created);
    }
    const actor = (key: SeedUserKey): AuthenticatedUser => {
      const a = accounts.get(key)!;
      return { id: a.id, email: a.email, fullName: a.fullName, role: a.role };
    };

    for (const r of SEED_REQUESTS) {
      const owner = actor(r.owner);
      const { request } = await this.requests.create(owner, {
        title: r.title,
        description: r.description,
        categoryId: categoryIds.get(r.category)!,
        building: r.building,
        room: r.room,
        priority: r.priority,
      });
      for (const step of r.flow) {
        const tech = r.technician ? actor(r.technician) : undefined;
        switch (step) {
          case 'assign':
            await this.requests.assign(
              actor('dispatcher'),
              request.id,
              tech!.id,
            );
            break;
          case 'start':
            await this.requests.start(tech!, request.id);
            break;
          case 'resolve':
            await this.requests.resolve(tech!, request.id, {
              resolutionNote:
                'Issue inspected and repaired; tested working on site.',
            });
            break;
          case 'close':
            await this.requests.close(owner, request.id);
            break;
          case 'cancel':
            await this.requests.cancel(owner, request.id);
            break;
        }
      }
      if (r.feedback)
        await this.requests.submitFeedback(owner, request.id, r.feedback);
    }

    const summary: SeedSummary = {
      driver: this.store.driver,
      categories: SEED_CATEGORIES.length,
      users: [...accounts.values()].map((u) => ({
        email: u.email,
        role: u.role,
        id: u.id,
      })),
      requests: SEED_REQUESTS.length,
      password: SEED_PASSWORD,
    };
    this.logger.log(
      `Seeded ${summary.categories} categories, ${summary.users.length} users and ${summary.requests} requests (${summary.driver} storage)`,
    );
    return summary;
  }
}
