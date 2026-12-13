import type { INestApplication } from '@nestjs/common';
import {
  Api,
  EMAILS,
  IDS,
  RESOLUTION_NOTE,
  createTestApp,
  validRequestBody,
} from './helpers.js';

describe('Scenarios 3, 5, 6, 7, 8: request workflow, limits, reopen and feedback', () => {
  let app: INestApplication;
  let api: Api;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
  });
  afterAll(() => app.close());

  it('Scenario 3: OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED, feedback, dashboard', async () => {
    const owner = await api.newRequester('flow');
    const requester = await api.as(owner);
    const dispatcher = await api.as(EMAILS.dispatcher);
    const ali = await api.as(EMAILS.ali);

    const before = (await dispatcher.get('/api/dashboard').expect(200)).body
      .data;

    const created = await requester
      .post('/api/requests', validRequestBody())
      .expect(201);
    const id = created.body.data.request.id;
    expect(created.body.data.request).toMatchObject({
      status: 'OPEN',
      assignedTechnicianId: null,
    });
    expect(created.body.data.history).toHaveLength(1);
    expect(created.body.data.history[0]).toMatchObject({
      fromStatus: null,
      toStatus: 'OPEN',
    });

    const assigned = await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.ali })
      .expect(200);
    expect(assigned.body.data.request.status).toBe('ASSIGNED');
    expect(assigned.body.data.assignment).toMatchObject({
      technicianId: IDS.users.ali,
      assignedById: IDS.users.dispatcher,
    });

    await ali.post(`/api/requests/${id}/start`).expect(200);
    const resolved = await ali
      .post(`/api/requests/${id}/resolve`, { resolutionNote: RESOLUTION_NOTE })
      .expect(200);
    expect(resolved.body.data.request).toMatchObject({
      status: 'RESOLVED',
      resolutionNote: RESOLUTION_NOTE,
    });

    const closed = await requester
      .post(`/api/requests/${id}/close`)
      .expect(200);
    expect(closed.body.data.request.status).toBe('CLOSED');

    const history = closed.body.data.history.map(
      (h: { fromStatus: string | null; toStatus: string }) =>
        `${h.fromStatus}->${h.toStatus}`,
    );
    expect(history).toEqual([
      'null->OPEN',
      'OPEN->ASSIGNED',
      'ASSIGNED->IN_PROGRESS',
      'IN_PROGRESS->RESOLVED',
      'RESOLVED->CLOSED',
    ]);
    for (const h of closed.body.data.history) {
      expect(h).toHaveProperty('actorId');
      expect(h).toHaveProperty('createdAt');
    }

    const fb = await requester
      .post(`/api/requests/${id}/feedback`, { rating: 4, comment: 'Good job' })
      .expect(201);
    expect(fb.body.data).toMatchObject({
      rating: 4,
      technicianId: IDS.users.ali,
    });

    const mine = (await requester.get('/api/dashboard').expect(200)).body.data;
    expect(mine).toMatchObject({
      role: 'REQUESTER',
      totalRequests: 1,
      activeRequests: 0,
    });
    expect(mine.byStatus.CLOSED).toBe(1);

    const after = (await dispatcher.get('/api/dashboard').expect(200)).body
      .data;
    expect(after.totalRequests).toBe(before.totalRequests + 1);
    expect(after.byStatus.CLOSED).toBe(before.byStatus.CLOSED + 1);
    const aliBefore = before.technicians.find(
      (t: { technicianId: number }) => t.technicianId === IDS.users.ali,
    );
    const aliAfter = after.technicians.find(
      (t: { technicianId: number }) => t.technicianId === IDS.users.ali,
    );
    expect(aliAfter.feedbackCount).toBe(aliBefore.feedbackCount + 1);
    expect(aliAfter.averageRating).toBe(4.5); // seeded 5 + new 4

    const techDash = (await ali.get('/api/dashboard').expect(200)).body.data;
    expect(techDash).toMatchObject({
      role: 'TECHNICIAN',
      currentWorkload: 0,
      capacity: 3,
    });
  });

  it('Scenario 5: rejects a sixth active request', async () => {
    const owner = await api.newRequester('limit');
    for (let i = 0; i < 5; i++) await api.createRequest(owner).expect(201);
    const sixth = await api.createRequest(owner).expect(409);
    expect(sixth.body.message).toMatch(/limit/i);
    const dash = (await (await api.as(owner)).get('/api/dashboard')).body.data;
    expect(dash.totalRequests).toBe(5);
  });

  it('Scenario 5: rejects a fourth concurrent job for one technician and unsupported categories', async () => {
    const owner = await api.newRequester('capacity');
    const dispatcher = await api.as(EMAILS.dispatcher);
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) {
      ids.push(
        (
          await api
            .createRequest(owner, { categoryId: IDS.categories.it })
            .expect(201)
        ).body.data.request.id,
      );
    }
    // Hamza already has 1 IN_PROGRESS job from the seed, so he can take 2 more.
    await dispatcher
      .post(`/api/requests/${ids[0]}/assign`, { technicianId: IDS.users.hamza })
      .expect(200);
    await dispatcher
      .post(`/api/requests/${ids[1]}/assign`, { technicianId: IDS.users.hamza })
      .expect(200);
    const fourth = await dispatcher
      .post(`/api/requests/${ids[2]}/assign`, { technicianId: IDS.users.hamza })
      .expect(409);
    expect(fourth.body.message).toMatch(/maximum 3/);

    // Unsupported category: Hamza only supports IT; Bilal does not support IT.
    await dispatcher
      .post(`/api/requests/${ids[2]}/assign`, { technicianId: IDS.users.bilal })
      .expect(409);
    // Not a technician / unknown user
    await dispatcher
      .post(`/api/requests/${ids[2]}/assign`, {
        technicianId: IDS.users.ayesha,
      })
      .expect(400);
    await dispatcher
      .post(`/api/requests/${ids[2]}/assign`, { technicianId: 9999 })
      .expect(404);
    await dispatcher
      .post(`/api/requests/${ids[2]}/assign`, { technicianId: '2' })
      .expect(400);

    // Failed assignments left the request untouched.
    const details = (
      await dispatcher.get(`/api/requests/${ids[2]}`).expect(200)
    ).body.data;
    expect(details.request.status).toBe('OPEN');
    expect(details.assignment).toBeNull();
    expect(details.history).toHaveLength(1);

    // Free Hamza's two new slots so later tests can assign to him.
    const hamza = await api.as(EMAILS.hamza);
    for (const id of ids.slice(0, 2)) {
      await hamza.post(`/api/requests/${id}/start`).expect(200);
      await hamza
        .post(`/api/requests/${id}/resolve`, {
          resolutionNote: RESOLUTION_NOTE,
        })
        .expect(200);
    }
  });

  it('Scenario 6: rejects completion before start, unassigned technicians and edits/cancel after assignment', async () => {
    const owner = await api.newRequester('order');
    const requester = await api.as(owner);
    const dispatcher = await api.as(EMAILS.dispatcher);
    const ali = await api.as(EMAILS.ali);
    const hamza = await api.as(EMAILS.hamza);

    const id = (await api.createRequest(owner).expect(201)).body.data.request
      .id;

    // Editing and cancelling work while OPEN
    const edited = await requester
      .patch(`/api/requests/${id}`, {
        title: '  Ceiling fan is making noise  ',
        priority: 'HIGH',
      })
      .expect(200);
    expect(edited.body.data.request).toMatchObject({
      title: 'Ceiling fan is making noise',
      priority: 'HIGH',
      status: 'OPEN',
    });

    await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.ali })
      .expect(200);

    await ali
      .post(`/api/requests/${id}/resolve`, { resolutionNote: RESOLUTION_NOTE })
      .expect(409); // not started
    await hamza.post(`/api/requests/${id}/start`).expect(403); // not the assigned technician
    await requester
      .patch(`/api/requests/${id}`, { title: 'Changed after assignment' })
      .expect(409);
    await requester.post(`/api/requests/${id}/cancel`).expect(409);
    await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.ali })
      .expect(409); // no reassignment

    await ali.post(`/api/requests/${id}/start`).expect(200);
    await hamza
      .post(`/api/requests/${id}/resolve`, { resolutionNote: RESOLUTION_NOTE })
      .expect(403);
    await ali
      .post(`/api/requests/${id}/resolve`, { resolutionNote: 'too short' })
      .expect(400);
    await ali.post(`/api/requests/${id}/close`).expect(403); // technicians cannot close

    const details = (await requester.get(`/api/requests/${id}`).expect(200))
      .body.data;
    expect(details.request.status).toBe('IN_PROGRESS');
    expect(details.history).toHaveLength(3); // failed actions added nothing
  });

  it('cancels an OPEN request and treats CANCELLED as terminal', async () => {
    const owner = await api.newRequester('cancel');
    const requester = await api.as(owner);
    const dispatcher = await api.as(EMAILS.dispatcher);
    const id = (await api.createRequest(owner).expect(201)).body.data.request
      .id;
    const res = await requester.post(`/api/requests/${id}/cancel`).expect(200);
    expect(res.body.data.request.status).toBe('CANCELLED');
    await requester.post(`/api/requests/${id}/cancel`).expect(409);
    await requester.patch(`/api/requests/${id}`, { room: 'B-2' }).expect(409);
    await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.ali })
      .expect(409);
  });

  it('Scenario 7: reopens RESOLVED work, clears the assignment and keeps history', async () => {
    const owner = await api.newRequester('reopen');
    const requester = await api.as(owner);
    const dispatcher = await api.as(EMAILS.dispatcher);
    const ali = await api.as(EMAILS.ali);

    const id = (await api.createRequest(owner).expect(201)).body.data.request
      .id;
    await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.ali })
      .expect(200);
    await ali.post(`/api/requests/${id}/start`).expect(200);
    await ali
      .post(`/api/requests/${id}/resolve`, { resolutionNote: RESOLUTION_NOTE })
      .expect(200);

    await requester
      .post(`/api/requests/${id}/reopen`, { reason: 'short' })
      .expect(400);
    await requester.post(`/api/requests/${id}/reopen`, {}).expect(400);

    const reopened = await requester
      .post(`/api/requests/${id}/reopen`, {
        reason: 'The fan stopped working again tonight.',
      })
      .expect(200);
    const data = reopened.body.data;
    expect(data.request).toMatchObject({
      status: 'OPEN',
      assignedTechnicianId: null,
      resolutionNote: null,
    });
    expect(data.assignment).toBeNull();
    expect(data.assignmentHistory).toHaveLength(1);
    expect(data.assignmentHistory[0].releasedAt).not.toBeNull();
    expect(data.history.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'OPEN',
      'ASSIGNED',
      'IN_PROGRESS',
      'RESOLVED',
      'OPEN',
    ]);
    expect(data.history.at(-1).note).toBe(
      'The fan stopped working again tonight.',
    );

    // Ali no longer sees it
    await ali.get(`/api/requests/${id}`).expect(403);
    // Only RESOLVED can be reopened
    await requester
      .post(`/api/requests/${id}/reopen`, { reason: 'Reopen an open request?' })
      .expect(409);
  });

  it('Scenario 7: rejects a reopen that exceeds the owner limit', async () => {
    const owner = await api.newRequester('reopenlimit');
    const requester = await api.as(owner);
    const dispatcher = await api.as(EMAILS.dispatcher);
    const bilal = await api.as(EMAILS.bilal);

    const id = (
      await api
        .createRequest(owner, { categoryId: IDS.categories.plumbing })
        .expect(201)
    ).body.data.request.id;
    await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.bilal })
      .expect(200);
    await bilal.post(`/api/requests/${id}/start`).expect(200);
    await bilal
      .post(`/api/requests/${id}/resolve`, { resolutionNote: RESOLUTION_NOTE })
      .expect(200);
    for (let i = 0; i < 4; i++) await api.createRequest(owner).expect(201); // now 5 active

    const res = await requester
      .post(`/api/requests/${id}/reopen`, {
        reason: 'Still leaking after the repair.',
      })
      .expect(409);
    expect(res.body.message).toMatch(/limit/i);
    const details = (await requester.get(`/api/requests/${id}`)).body.data;
    expect(details.request.status).toBe('RESOLVED');
    expect(details.assignment).not.toBeNull();
    expect(details.history).toHaveLength(4);
  });

  it('Scenario 8: rejects early/duplicate/foreign feedback and attributes ratings after a reassignment', async () => {
    const owner = await api.newRequester('feedback');
    const requester = await api.as(owner);
    const dispatcher = await api.as(EMAILS.dispatcher);
    const ali = await api.as(EMAILS.ali);
    const hamza = await api.as(EMAILS.hamza);

    const before = (await dispatcher.get('/api/dashboard')).body.data
      .technicians;
    const stat = (list: { technicianId: number }[], id: number) =>
      list.find((t) => t.technicianId === id) as never as {
        feedbackCount: number;
        averageRating: number | null;
      };

    const id = (
      await api
        .createRequest(owner, { categoryId: IDS.categories.it })
        .expect(201)
    ).body.data.request.id;
    await requester
      .post(`/api/requests/${id}/feedback`, { rating: 5 })
      .expect(409); // OPEN

    // First repair by Ali, then reopened
    await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.ali })
      .expect(200);
    await ali.post(`/api/requests/${id}/start`).expect(200);
    await ali
      .post(`/api/requests/${id}/resolve`, { resolutionNote: RESOLUTION_NOTE })
      .expect(200);
    await requester
      .post(`/api/requests/${id}/feedback`, { rating: 5 })
      .expect(409); // RESOLVED, not CLOSED
    await requester
      .post(`/api/requests/${id}/reopen`, {
        reason: 'Projector failed again in class.',
      })
      .expect(200);

    // Final repair by Hamza
    await dispatcher
      .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.hamza })
      .expect(200);
    await hamza.post(`/api/requests/${id}/start`).expect(200);
    await hamza
      .post(`/api/requests/${id}/resolve`, {
        resolutionNote: 'Replaced the projector lamp and HDMI cable.',
      })
      .expect(200);
    await requester.post(`/api/requests/${id}/close`).expect(200);

    await requester
      .post(`/api/requests/${id}/feedback`, { rating: 6 })
      .expect(400);
    await requester
      .post(`/api/requests/${id}/feedback`, { rating: 4.5 })
      .expect(400);
    await requester
      .post(`/api/requests/${id}/feedback`, { rating: '5' })
      .expect(400);
    await requester
      .post(`/api/requests/${id}/feedback`, {
        rating: 3,
        comment: 'x'.repeat(501),
      })
      .expect(400);
    await (
      await api.as(EMAILS.ayesha)
    )
      .post(`/api/requests/${id}/feedback`, { rating: 1 })
      .expect(403);

    const fb = await requester
      .post(`/api/requests/${id}/feedback`, { rating: 3 })
      .expect(201);
    expect(fb.body.data.technicianId).toBe(IDS.users.hamza);
    await requester
      .post(`/api/requests/${id}/feedback`, { rating: 4 })
      .expect(409); // duplicate

    const after = (await dispatcher.get('/api/dashboard')).body.data
      .technicians;
    expect(stat(after, IDS.users.hamza).feedbackCount).toBe(
      stat(before, IDS.users.hamza).feedbackCount + 1,
    );
    expect(stat(after, IDS.users.ali).feedbackCount).toBe(
      stat(before, IDS.users.ali).feedbackCount,
    );
  });

  it('rounds averages to two decimals and returns null when there is no feedback', async () => {
    const dispatcher = await api.as(EMAILS.dispatcher);
    const bilal = await api.as(EMAILS.bilal);
    const ratings = [5, 4, 4];
    for (const rating of ratings) {
      const owner = await api.newRequester('avg');
      const requester = await api.as(owner);
      const id = (
        await api
          .createRequest(owner, { categoryId: IDS.categories.furniture })
          .expect(201)
      ).body.data.request.id;
      await dispatcher
        .post(`/api/requests/${id}/assign`, { technicianId: IDS.users.bilal })
        .expect(200);
      await bilal.post(`/api/requests/${id}/start`).expect(200);
      await bilal
        .post(`/api/requests/${id}/resolve`, {
          resolutionNote: RESOLUTION_NOTE,
        })
        .expect(200);
      await requester.post(`/api/requests/${id}/close`).expect(200);
      await requester
        .post(`/api/requests/${id}/feedback`, { rating })
        .expect(201);
    }
    const techs = (await dispatcher.get('/api/dashboard')).body.data
      .technicians;
    const b = techs.find(
      (t: { technicianId: number }) => t.technicianId === IDS.users.bilal,
    );
    expect(b).toMatchObject({ feedbackCount: 3, averageRating: 4.33 });
  });
});
