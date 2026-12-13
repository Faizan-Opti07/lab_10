import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';

/**
 * Seeded IDs (deterministic, see src/seed/seed.data.ts)
 * Users:      1 dispatcher, 2 tech Ali (Electrical, IT), 3 tech Bilal (Plumbing, Furniture),
 *             4 tech Hamza (IT), 5 requester Ayesha, 6 requester Usman
 * Categories: 1 Electrical, 2 Plumbing, 3 IT Support, 4 Furniture
 * Requests:   1 Ayesha OPEN (IT), 2 Ayesha ASSIGNED->Bilal (Plumbing),
 *             3 Ayesha CLOSED by Ali + feedback 5, 4 Usman IN_PROGRESS Hamza (IT),
 *             5 Usman RESOLVED by Bilal (Furniture), 6 Usman CANCELLED (Electrical)
 */
export const IDS = {
  users: { dispatcher: 1, ali: 2, bilal: 3, hamza: 4, ayesha: 5, usman: 6 },
  categories: { electrical: 1, plumbing: 2, it: 3, furniture: 4 },
} as const;

export const EMAILS = {
  dispatcher: 'dispatcher@fixflow.test',
  ali: 'tech.ali@fixflow.test',
  bilal: 'tech.bilal@fixflow.test',
  hamza: 'tech.hamza@fixflow.test',
  ayesha: 'ayesha@fixflow.test',
  usman: 'usman@fixflow.test',
} as const;
export const PASSWORD = 'Password123';

export async function createTestApp(
  customize?: (builder: TestingModuleBuilder) => TestingModuleBuilder,
): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (customize) builder = customize(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });
  Logger.overrideLogger(false);
  configureApp(app);
  await app.init();
  return app;
}

export class Api {
  private tokens = new Map<string, string>();
  constructor(readonly app: INestApplication) {}

  get http() {
    return request(this.app.getHttpServer());
  }

  async login(email: string, password = PASSWORD): Promise<string> {
    const cached = this.tokens.get(email);
    if (cached) return cached;
    const res = await this.http
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    const token = res.body.data.accessToken as string;
    this.tokens.set(email, token);
    return token;
  }

  async as(email: string) {
    const token = await this.login(email);
    const auth = { Authorization: `Bearer ${token}` };
    const http = () => this.http;
    return {
      get: (url: string) => http().get(url).set(auth),
      post: (url: string, body?: object) =>
        http()
          .post(url)
          .set(auth)
          .send(body ?? {}),
      patch: (url: string, body?: object) =>
        http()
          .patch(url)
          .set(auth)
          .send(body ?? {}),
    };
  }

  /** Registers a fresh requester and returns its email. */
  async newRequester(prefix: string): Promise<string> {
    const email = `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@fixflow.test`;
    await this.http
      .post('/api/auth/register')
      .send({ fullName: `Test ${prefix}`, email, password: PASSWORD })
      .expect(201);
    return email;
  }

  /** Creates a request as `email`; await it, then check status with `expectStatus`. */
  createRequest(email: string, overrides: Record<string, unknown> = {}) {
    const run = async () => {
      const client = await this.as(email);
      return client.post('/api/requests', validRequestBody(overrides));
    };
    return {
      expect: async (status: number) => {
        const res = await run();
        if (res.status !== status) {
          throw new Error(
            `Expected ${status} but got ${res.status}: ${JSON.stringify(res.body)}`,
          );
        }
        return res;
      },
    };
  }
}

export function validRequestBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Ceiling fan not working',
    description:
      'The ceiling fan in the room does not start even at the highest setting.',
    categoryId: IDS.categories.electrical,
    building: 'Academic Block A',
    room: 'A-12',
    priority: 'MEDIUM',
    ...overrides,
  };
}

export const RESOLUTION_NOTE =
  'Replaced the faulty part and tested it on site.';
