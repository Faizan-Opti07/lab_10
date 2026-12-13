import type { INestApplication } from '@nestjs/common';
import {
  Api,
  EMAILS,
  IDS,
  createTestApp,
  validRequestBody,
} from './helpers.js';

describe('Scenarios 4 & 9: validation, search, filters, pagination, categories, reset', () => {
  let app: INestApplication;
  let api: Api;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
  });
  afterAll(() => app.close());

  describe('Scenario 4: input validation', () => {
    it('rejects short descriptions, whitespace-only text and unknown body fields', async () => {
      const owner = await api.newRequester('val');
      const r = await api.as(owner);
      await r
        .post('/api/requests', validRequestBody({ description: 'too short' }))
        .expect(400);
      await r
        .post('/api/requests', validRequestBody({ title: '        ' }))
        .expect(400);
      await r
        .post(
          '/api/requests',
          validRequestBody({ description: `   ${'a'.repeat(15)}    ` }),
        )
        .expect(400); // 15 after trim
      const unknown = await r
        .post('/api/requests', validRequestBody({ urgent: true }))
        .expect(400);
      expect(unknown.body.message).toContain(
        'property urgent should not exist',
      );
      for (const field of [
        'status',
        'requesterId',
        'assignedTechnicianId',
        'createdAt',
        'history',
        'id',
      ]) {
        await r
          .post('/api/requests', validRequestBody({ [field]: 1 }))
          .expect(400);
      }
      await r
        .post('/api/requests', validRequestBody({ categoryId: '1' }))
        .expect(400);
      await r
        .post('/api/requests', validRequestBody({ categoryId: 1.5 }))
        .expect(400);
      await r
        .post('/api/requests', validRequestBody({ categoryId: 999 }))
        .expect(404);
    });

    it('rejects invalid enum values', async () => {
      const owner = await api.newRequester('enum');
      const r = await api.as(owner);
      await r
        .post('/api/requests', validRequestBody({ priority: 'URGENT' }))
        .expect(400);
      await r
        .post('/api/requests', validRequestBody({ priority: 'low' }))
        .expect(400);
      await r.get('/api/requests?status=DONE').expect(400);
      await r.get('/api/requests?priority=SUPER').expect(400);
    });

    it('rejects malformed route IDs before the controller runs', async () => {
      const d = await api.as(EMAILS.dispatcher);
      for (const bad of [
        'abc',
        '0',
        '-1',
        '1.5',
        '1e2',
        '99999999999',
        '%20',
      ]) {
        const res = await d.get(`/api/requests/${bad}`).expect(400);
        expect(res.body.message).toBe('id must be a positive integer');
      }
      await d.patch('/api/categories/abc', { active: false }).expect(400);
      await d.post('/api/requests/xyz/assign', { technicianId: 2 }).expect(400);
    });

    it('rejects invalid pagination and filter numbers', async () => {
      const d = await api.as(EMAILS.dispatcher);
      for (const qs of [
        'page=0',
        'page=-1',
        'page=1.5',
        'page=abc',
        'limit=0',
        'limit=51',
        'limit=10.5',
        'limit=',
        'categoryId=x',
        'categoryId=0',
        'unknown=1',
      ]) {
        await d.get(`/api/requests?${qs}`).expect(400);
      }
      await d.get('/api/requests?limit=50&page=1').expect(200);
    });

    it('validates updates as carefully as creation', async () => {
      const owner = await api.newRequester('upd');
      const r = await api.as(owner);
      const id = (await api.createRequest(owner).expect(201)).body.data.request
        .id;
      await r.patch(`/api/requests/${id}`, {}).expect(400); // empty body
      await r.patch(`/api/requests/${id}`, { status: 'CLOSED' }).expect(400);
      await r.patch(`/api/requests/${id}`, { requesterId: 1 }).expect(400);
      await r
        .patch(`/api/requests/${id}`, { assignedTechnicianId: 2 })
        .expect(400);
      await r.patch(`/api/requests/${id}`, { title: 'abc' }).expect(400);
      await r.patch(`/api/requests/${id}`, { title: null }).expect(400);
      await r.patch(`/api/requests/${id}`, { priority: 'NOW' }).expect(400);
      await r.patch(`/api/requests/${id}`, { room: '   ' }).expect(400);
      const ok = await r
        .patch(`/api/requests/${id}`, { room: 'A-13' })
        .expect(200);
      expect(ok.body.data.request.requesterId).toBeDefined();
      expect(ok.body.data.history).toHaveLength(1); // editing does not touch history
    });

    it('validates category bodies', async () => {
      const d = await api.as(EMAILS.dispatcher);
      await d
        .post('/api/categories', {
          name: 'AB',
          description: 'Valid description here',
        })
        .expect(400);
      await d
        .post('/api/categories', { name: 'Painting', description: 'short' })
        .expect(400);
      await d
        .post('/api/categories', {
          name: 'Painting',
          description: 'Wall painting jobs',
          active: 'true',
        })
        .expect(400);
      await d
        .post('/api/categories', {
          name: 'electrical',
          description: 'Duplicate name check',
        })
        .expect(409);
      await d.patch('/api/categories/1', {}).expect(400);
      await d.patch('/api/categories/999', { active: false }).expect(404);
    });
  });

  describe('Scenario 9: search, filters, pagination and scoping', () => {
    it('combines case-insensitive search with filters', async () => {
      const d = await api.as(EMAILS.dispatcher);
      const res = await d.get('/api/requests?search=PIPE').expect(200);
      expect(
        res.body.data.items.map((r: { title: string }) => r.title),
      ).toEqual(['Leaking pipe under sink']);

      const combined = await d
        .get(
          `/api/requests?search=lab&categoryId=${IDS.categories.it}&status=IN_PROGRESS&priority=HIGH`,
        )
        .expect(200);
      expect(combined.body.data.pagination.totalItems).toBe(1);
      expect(combined.body.data.items[0].title).toBe('Lab network is down');

      const none = await d
        .get(`/api/requests?search=lab&priority=LOW`)
        .expect(200);
      expect(none.body.data.items).toEqual([]);
      expect(none.body.data.pagination.totalItems).toBe(0);
    });

    it('applies user scope before totals and pagination', async () => {
      const ayesha = await api.as(EMAILS.ayesha);
      const usman = await api.as(EMAILS.usman);
      const bilal = await api.as(EMAILS.bilal);
      const a = (await ayesha.get('/api/requests').expect(200)).body.data;
      expect(a.pagination.totalItems).toBe(3);
      expect(
        a.items.every(
          (r: { requesterId: number }) => r.requesterId === IDS.users.ayesha,
        ),
      ).toBe(true);
      const u = (await usman.get('/api/requests?search=pipe').expect(200)).body
        .data;
      expect(u.pagination.totalItems).toBe(0); // Ayesha's pipe request is invisible to Usman
      const b = (await bilal.get('/api/requests').expect(200)).body.data;
      expect(b.pagination.totalItems).toBe(2); // requests 2 and 5
    });

    it('paginates newest first with ID tie-breaker and defaults page=1, limit=10', async () => {
      const d = await api.as(EMAILS.dispatcher);
      const all = (await d.get('/api/requests?limit=50').expect(200)).body.data;
      const ids = all.items.map((r: { id: number }) => r.id);
      const sorted = [...all.items].sort(
        (
          x: { createdAt: string; id: number },
          y: { createdAt: string; id: number },
        ) => y.createdAt.localeCompare(x.createdAt) || y.id - x.id,
      );
      expect(ids).toEqual(sorted.map((r: { id: number }) => r.id));

      const def = (await d.get('/api/requests').expect(200)).body.data
        .pagination;
      expect(def).toMatchObject({ page: 1, limit: 10 });

      const p1 = (await d.get('/api/requests?limit=2&page=1').expect(200)).body
        .data;
      const p2 = (await d.get('/api/requests?limit=2&page=2').expect(200)).body
        .data;
      expect(p1.items).toHaveLength(2);
      expect(p2.items[0].id).toBe(ids[2]);
      expect(p2.pagination).toMatchObject({
        page: 2,
        limit: 2,
        totalItems: all.pagination.totalItems,
        totalPages: Math.ceil(all.pagination.totalItems / 2),
      });
    });

    it('returns details with assignment and chronological history', async () => {
      const d = await api.as(EMAILS.dispatcher);
      const res = (await d.get('/api/requests/3').expect(200)).body.data;
      expect(res.request.status).toBe('CLOSED');
      expect(res.assignment.technicianId).toBe(IDS.users.ali);
      expect(res.history.map((h: { toStatus: string }) => h.toStatus)).toEqual([
        'OPEN',
        'ASSIGNED',
        'IN_PROGRESS',
        'RESOLVED',
        'CLOSED',
      ]);
      expect(res.feedback.rating).toBe(5);
    });

    it('returns null averages for technicians with no feedback', async () => {
      const d = await api.as(EMAILS.dispatcher);
      const techs = (await d.get('/api/dashboard').expect(200)).body.data
        .technicians;
      expect(
        techs.find(
          (t: { technicianId: number }) => t.technicianId === IDS.users.bilal,
        ),
      ).toMatchObject({ feedbackCount: 0, averageRating: null });
      expect(
        techs.find(
          (t: { technicianId: number }) => t.technicianId === IDS.users.ali,
        ),
      ).toMatchObject({ feedbackCount: 1, averageRating: 5 });
    });
  });

  describe('Scenario 9: categories, deactivation and seeded data reset', () => {
    it('lists the four seeded active categories for any authenticated user', async () => {
      const t = await api.as(EMAILS.hamza);
      const res = await t.get('/api/categories').expect(200);
      expect(res.body.data.map((c: { name: string }) => c.name)).toEqual([
        'Electrical',
        'Plumbing',
        'IT Support',
        'Furniture',
      ]);
      await api.http.get('/api/categories').expect(401);
      await t.get('/api/categories?includeInactive=true').expect(403);
    });

    it('dispatcher creates, renames and deactivates; history is kept', async () => {
      const d = await api.as(EMAILS.dispatcher);
      const created = await d
        .post('/api/categories', {
          name: '  Painting ',
          description: 'Wall painting and touch-up jobs.',
        })
        .expect(201);
      expect(created.body.data).toMatchObject({
        name: 'Painting',
        active: true,
      });
      const cid = created.body.data.id;

      const owner = await api.newRequester('cat');
      await api.createRequest(owner, { categoryId: cid }).expect(201);
      await d
        .patch(`/api/categories/${cid}`, {
          description: 'Painting walls, doors and railings.',
        })
        .expect(200);

      const off = await d
        .patch(`/api/categories/${cid}`, { active: false })
        .expect(200);
      expect(off.body.data.active).toBe(false);

      const active = (await d.get('/api/categories').expect(200)).body.data;
      expect(active.find((c: { id: number }) => c.id === cid)).toBeUndefined();
      const allCats = (
        await d.get('/api/categories?includeInactive=true').expect(200)
      ).body.data;
      expect(allCats.find((c: { id: number }) => c.id === cid)).toMatchObject({
        active: false,
      });

      const rejected = await api
        .createRequest(owner, { categoryId: cid })
        .expect(400);
      expect(rejected.body.message).toMatch(/inactive/);

      const historical = (
        await d.get(`/api/requests?categoryId=${cid}`).expect(200)
      ).body.data;
      expect(historical.pagination.totalItems).toBe(1);
    });

    it('POST /api/admin/reset (dispatcher only) restores the seeded data', async () => {
      const owner = await api.newRequester('reset');
      await api.createRequest(owner).expect(201);
      await (await api.as(EMAILS.ayesha)).post('/api/admin/reset').expect(403);

      const d = await api.as(EMAILS.dispatcher);
      await d.post('/api/admin/reset').expect(200);
      const after = (await d.get('/api/requests?limit=50').expect(200)).body
        .data;
      expect(after.pagination.totalItems).toBe(6);
      expect(after.items.map((r: { id: number }) => r.id).sort()).toEqual([
        1, 2, 3, 4, 5, 6,
      ]);
      const cats = (
        await d.get('/api/categories?includeInactive=true').expect(200)
      ).body.data;
      expect(cats).toHaveLength(4);
      // Old registration is gone after the reset
      await api.http
        .post('/api/auth/login')
        .send({ email: owner, password: 'Password123' })
        .expect(401);
    });
  });
});
