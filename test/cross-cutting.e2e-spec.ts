import type { INestApplication } from '@nestjs/common';
import { Api, EMAILS, IDS, createTestApp } from './helpers.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('Scenario 10 & 11: request IDs, envelope and concurrency', () => {
  let app: INestApplication;
  let api: Api;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
  });
  afterAll(() => app.close());

  describe('Scenario 10: request ID and success envelope', () => {
    it('adds X-Request-Id to success and error responses', async () => {
      const ok = await (
        await api.as(EMAILS.ayesha)
      )
        .get('/api/categories')
        .expect(200);
      expect(ok.headers['x-request-id']).toMatch(UUID);
      expect(ok.body).toEqual({
        success: true,
        data: expect.any(Array),
        requestId: ok.headers['x-request-id'],
      });

      for (const res of [
        await api.http.get('/api/requests').expect(401),
        await api.http.post('/api/auth/login').send({}).expect(400),
        await api.http.get('/api/does-not-exist').expect(404),
      ]) {
        expect(res.headers['x-request-id']).toMatch(UUID);
        expect(res.body.success).toBeUndefined(); // errors are never wrapped as success
        expect(res.body).toHaveProperty('statusCode');
        expect(JSON.stringify(res.body)).not.toMatch(/stack|at .*\.js/);
      }
    });

    it('keeps 201 for creation and wraps only once', async () => {
      const res = await api
        .createRequest(await api.newRequester('wrap'))
        .expect(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.success).toBeUndefined();
      expect(res.body.data.request.id).toEqual(expect.any(Number));
    });

    it('generates a unique ID per request', async () => {
      const ids = new Set<string>();
      for (let i = 0; i < 5; i++)
        ids.add((await api.http.get('/api/requests')).headers['x-request-id']);
      expect(ids.size).toBe(5);
    });
  });

  describe('Scenario 11: competing requests near a capacity limit', () => {
    it('concurrent assignments never exceed technician capacity; failures add no history', async () => {
      const owner = await api.newRequester('race');
      const dispatcher = await api.as(EMAILS.dispatcher);
      const ids: number[] = [];
      for (let i = 0; i < 5; i++) {
        ids.push(
          (await api.createRequest(owner).expect(201)).body.data.request.id,
        );
      }
      // Ali has 0 active jobs -> exactly 3 of 5 parallel assignments may succeed.
      const results = await Promise.all(
        ids.map((id) =>
          dispatcher.post(`/api/requests/${id}/assign`, {
            technicianId: IDS.users.ali,
          }),
        ),
      );
      const codes = results.map((r) => r.status).sort((a, b) => a - b);
      expect(codes).toEqual([200, 200, 200, 409, 409]);

      const dash = (await dispatcher.get('/api/dashboard')).body.data;
      expect(
        dash.technicians.find(
          (t: { technicianId: number }) => t.technicianId === IDS.users.ali,
        ).currentWorkload,
      ).toBe(3);

      for (const [i, res] of results.entries()) {
        if (res.status !== 409) continue;
        const details = (await dispatcher.get(`/api/requests/${ids[i]}`)).body
          .data;
        expect(details.request.status).toBe('OPEN');
        expect(details.assignment).toBeNull();
        expect(details.history).toHaveLength(1);
      }
    });

    it('concurrent creations never exceed the five-active-request limit', async () => {
      const owner = await api.newRequester('race2');
      const client = await api.as(owner);
      const results = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          client.post('/api/requests', {
            title: `Parallel request ${i}`,
            description:
              'Created in parallel to test the active request limit.',
            categoryId: IDS.categories.plumbing,
            building: 'Hostel 1',
            room: `R-${i}`,
            priority: 'LOW',
          }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(5);
      expect(results.filter((r) => r.status === 409)).toHaveLength(3);
      const list = (await client.get('/api/requests')).body.data;
      expect(list.pagination.totalItems).toBe(5);
    });

    it('two competing state changes on one request: only one wins', async () => {
      const owner = await api.newRequester('race3');
      const requester = await api.as(owner);
      const dispatcher = await api.as(EMAILS.dispatcher);
      const id = (
        await api
          .createRequest(owner, { categoryId: IDS.categories.plumbing })
          .expect(201)
      ).body.data.request.id;
      const [cancel, assign] = await Promise.all([
        requester.post(`/api/requests/${id}/cancel`),
        dispatcher.post(`/api/requests/${id}/assign`, {
          technicianId: IDS.users.bilal,
        }),
      ]);
      expect([cancel.status, assign.status].sort((a, b) => a - b)).toEqual([
        200, 409,
      ]);
      const details = (await requester.get(`/api/requests/${id}`)).body.data;
      expect(details.history).toHaveLength(2);
    });
  });
});
