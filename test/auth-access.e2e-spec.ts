import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Api, EMAILS, IDS, PASSWORD, createTestApp } from './helpers.js';

describe('Scenario 1 & 2: accounts, tokens and access control', () => {
  let app: INestApplication;
  let api: Api;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
  });
  afterAll(() => app.close());

  describe('registration and login', () => {
    it('registers a REQUESTER, normalizes email and never returns the password or hash', async () => {
      const res = await api.http
        .post('/api/auth/register')
        .send({
          fullName: '  Faizan Test  ',
          email: '  New.User@Example.COM ',
          password: 'Secret123',
        })
        .expect(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        fullName: 'Faizan Test',
        email: 'new.user@example.com',
        role: 'REQUESTER',
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password|Secret123/i);
    });

    it('rejects a duplicate email after normalization with 409', async () => {
      const res = await api.http
        .post('/api/auth/register')
        .send({
          fullName: 'Duplicate User',
          email: 'NEW.USER@example.com',
          password: 'Secret123',
        })
        .expect(409);
      expect(res.body.message).toMatch(/already exists/);
    });

    it('rejects role escalation and other unknown fields with 400', async () => {
      for (const extra of [
        { role: 'DISPATCHER' },
        { id: 99 },
        { categoryIds: [1] },
      ]) {
        const res = await api.http
          .post('/api/auth/register')
          .send({
            fullName: 'Sneaky User',
            email: `sneaky${Object.keys(extra)[0]}@x.com`,
            password: 'Secret123',
            ...extra,
          })
          .expect(400);
        expect(JSON.stringify(res.body.message)).toMatch(/should not exist/);
      }
    });

    it('validates name, email and password rules', async () => {
      const bad = [
        { fullName: 'Al', email: 'a@b.com', password: 'Secret123' },
        {
          fullName: 'Valid Name',
          email: 'not-an-email',
          password: 'Secret123',
        },
        { fullName: 'Valid Name', email: 'a1@b.com', password: 'short1' },
        { fullName: 'Valid Name', email: 'a2@b.com', password: 'onlyletters' },
        { fullName: 'Valid Name', email: 'a3@b.com', password: '12345678' },
        { fullName: '     ', email: 'a4@b.com', password: 'Secret123' },
      ];
      for (const body of bad)
        await api.http.post('/api/auth/register').send(body).expect(400);
    });

    it('logs in with valid credentials and returns a signed JWT with expiry', async () => {
      const res = await api.http
        .post('/api/auth/login')
        .send({ email: 'NEW.USER@example.com', password: 'Secret123' })
        .expect(200);
      expect(res.body.data.tokenType).toBe('Bearer');
      expect(res.body.data.accessToken.split('.')).toHaveLength(3);
      const payload = new JwtService().decode(res.body.data.accessToken);
      expect(payload.exp).toBeGreaterThan(payload.iat);
      expect(JSON.stringify(res.body.data.user)).not.toMatch(/password/i);
    });

    it('rejects an incorrect password and an unknown email with the same 401', async () => {
      const a = await api.http
        .post('/api/auth/login')
        .send({ email: EMAILS.ayesha, password: 'WrongPass1' })
        .expect(401);
      const b = await api.http
        .post('/api/auth/login')
        .send({ email: 'nobody@x.com', password: 'WrongPass1' })
        .expect(401);
      expect(a.body.message).toBe(b.body.message);
    });

    it('does not trim passwords', async () => {
      await api.http
        .post('/api/auth/login')
        .send({ email: EMAILS.ayesha, password: ` ${PASSWORD} ` })
        .expect(401);
    });
  });

  describe('token authentication', () => {
    it('rejects a missing token with 401', async () => {
      await api.http.get('/api/requests').expect(401);
    });

    it('rejects a malformed / invalid token with 401', async () => {
      await api.http
        .get('/api/requests')
        .set('Authorization', 'Bearer not.a.jwt')
        .expect(401);
      await api.http
        .get('/api/requests')
        .set('Authorization', 'Basic abc')
        .expect(401);
    });

    it('rejects a token signed with a different secret with 401', async () => {
      const forged = await new JwtService({
        secret: 'another-secret-another-secret-another!!',
      }).signAsync({ sub: IDS.users.dispatcher, role: 'DISPATCHER' });
      await api.http
        .get('/api/requests')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });

    it('rejects an expired token with 401', async () => {
      const expired = await new JwtService({
        secret: process.env.JWT_SECRET,
      }).signAsync({
        sub: IDS.users.ayesha,
        role: 'REQUESTER',
        exp: Math.floor(Date.now() / 1000) - 60,
      });
      const res = await api.http
        .get('/api/requests')
        .set('Authorization', `Bearer ${expired}`)
        .expect(401);
      expect(res.body.message).toMatch(/expired/);
    });

    it('takes the role from the stored account, not from the token claims', async () => {
      // A requester token whose "role" claim was edited would fail the signature; a validly
      // signed token for a requester id still only grants REQUESTER permissions.
      const token = await new JwtService({
        secret: process.env.JWT_SECRET,
      }).signAsync(
        { sub: IDS.users.ayesha, role: 'DISPATCHER' },
        { expiresIn: 60 },
      );
      const res = await api.http
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.data.role).toBe('REQUESTER');
    });
  });

  describe('role and ownership checks', () => {
    it('blocks cross-role operations with 403', async () => {
      const requester = await api.as(EMAILS.ayesha);
      const tech = await api.as(EMAILS.ali);
      const dispatcher = await api.as(EMAILS.dispatcher);

      await requester
        .post('/api/requests/1/assign', { technicianId: IDS.users.ali })
        .expect(403);
      await requester
        .post('/api/categories', {
          name: 'Painting',
          description: 'Wall painting jobs',
        })
        .expect(403);
      await tech.post('/api/requests', { title: 'x' }).expect(403);
      await tech
        .post('/api/requests/1/assign', { technicianId: IDS.users.ali })
        .expect(403);
      await tech.post('/api/requests/3/close').expect(403);
      await dispatcher.post('/api/requests', { title: 'x' }).expect(403);
      await dispatcher.post('/api/requests/4/start').expect(403);
      await dispatcher.post('/api/requests/5/close').expect(403);
    });

    it("prevents a requester from reading or changing another requester's record (403)", async () => {
      const ayesha = await api.as(EMAILS.ayesha);
      // Request 4 belongs to Usman.
      await ayesha.get('/api/requests/4').expect(403);
      await ayesha
        .patch('/api/requests/4', { title: 'Hijacked title' })
        .expect(403);
      await ayesha.post('/api/requests/4/cancel').expect(403);
      await ayesha.post('/api/requests/5/close').expect(403);
      await ayesha
        .post('/api/requests/5/reopen', { reason: 'I want to reopen this' })
        .expect(403);
    });

    it('limits a technician to assigned requests', async () => {
      const ali = await api.as(EMAILS.ali);
      await ali.get('/api/requests/4').expect(403); // assigned to Hamza
      const list = await ali.get('/api/requests').expect(200);
      expect(
        list.body.data.items.every(
          (r: { assignedTechnicianId: number }) =>
            r.assignedTechnicianId === IDS.users.ali,
        ),
      ).toBe(true);
    });

    it('returns 404 for a request that does not exist', async () => {
      const dispatcher = await api.as(EMAILS.dispatcher);
      await dispatcher.get('/api/requests/9999').expect(404);
    });

    it('has no public route for creating privileged accounts', async () => {
      await api.http.post('/api/users').send({}).expect(404);
      await api.http.post('/api/auth/register-technician').send({}).expect(404);
      const dispatcher = await api.as(EMAILS.dispatcher);
      await dispatcher.post('/api/users', {}).expect(404);
    });
  });
});
