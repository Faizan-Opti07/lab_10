/**
 * End-to-end check of the Nest request pipeline.
 * Boots the real AppModule on a free port and sends one request down each path:
 * middleware, guards, interceptor, pipes, controller/service and exception filter.
 *
 *   npm run test:pipeline
 */
import 'reflect-metadata';
import { strict as assert } from 'assert';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '../src/app.module';

type Res = { status: number; headers: Headers; body: any };

let base = '';
async function call(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Res> {
  const res = await fetch(base + path, {
    method: init.method || 'GET',
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers || {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}

const stages = (r: Res) => r.body.meta.pipeline.map((s: any) => s.stage);
const validOrder = {
  firstName: 'Faizan',
  lastName: 'Tariq',
  email: 'faizan@students.au.edu.pk',
  address: 'Campus H-10, Block B',
  city: 'Islamabad',
  items: [{ productId: 3, quantity: 2 }],
  ethicsAccepted: true,
};

const tests: [string, () => Promise<void>][] = [
  ['middleware sets request id + security headers', async () => {
    const r = await call('/health', { headers: { 'x-request-id': 'test-request-0001' } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-request-id'), 'test-request-0001');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.body.meta.requestId, 'test-request-0001');
  }],
  ['success runs every stage in order and is wrapped', async () => {
    const r = await call('/products?sort=price-asc');
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.deepEqual(stages(r), ['middleware', 'guard', 'guard', 'interceptor', 'pipe', 'controller', 'service', 'interceptor']);
    assert.ok(r.headers.get('x-response-time'));
    const prices = r.body.data.data.map((p: any) => p.price);
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  }],
  ['catalog has all 17 products and the books category', async () => {
    const all = await call('/products');
    assert.equal(all.body.data.total, 17);
    const books = await call('/products?category=books');
    assert.equal(books.status, 200);
    assert.equal(books.body.data.total, 2);
  }],
  ['pipe coerces query strings', async () => {
    const r = await call('/products?minPrice=40&inStock=true');
    assert.equal(r.status, 200);
    assert.ok(r.body.data.data.every((p: any) => p.price >= 40));
  }],
  ['pipe rejects bad query → 400 via filter', async () => {
    const r = await call('/products?category=weapons&minPrice=abc');
    assert.equal(r.status, 400);
    assert.equal(r.body.success, false);
    assert.equal(r.body.error.details.length, 2);
    assert.deepEqual(stages(r).slice(-2), ['pipe', 'filter']);
  }],
  ['ParseIdPipe rejects non-numeric id → 400', async () => {
    const r = await call('/products/abc');
    assert.equal(r.status, 400);
    assert.ok(!stages(r).includes('controller'));
  }],
  ['service throws 404 → filter', async () => {
    const r = await call('/products/999');
    assert.equal(r.status, 404);
    assert.deepEqual(stages(r).slice(-2), ['service', 'filter']);
  }],
  ['ApiKeyGuard blocks staff route without key → 401', async () => {
    const r = await call('/orders');
    assert.equal(r.status, 401);
    assert.ok(!stages(r).includes('interceptor'), 'guard must stop before interceptor');
  }],
  ['ApiKeyGuard lets staff in with key', async () => {
    const r = await call('/orders', { headers: { 'x-api-key': 'void-lab-admin' } });
    assert.equal(r.status, 200);
    assert.ok(r.body.data.total >= 1);
  }],
  ['order body is validated, all problems listed', async () => {
    const r = await call('/orders', { method: 'POST', body: { firstName: 'A', email: 'nope', items: [], ethicsAccepted: false } });
    assert.equal(r.status, 400);
    const fields = r.body.error.details.map((d: any) => d.field);
    for (const f of ['firstName', 'lastName', 'email', 'address', 'city', 'items', 'ethicsAccepted']) assert.ok(fields.includes(f), f);
  }],
  ['order uses server prices, strips client price/total', async () => {
    const r = await call('/orders', {
      method: 'POST',
      body: { ...validOrder, total: 1, items: [{ productId: 3, quantity: 2, price: 0.01 }], promoCode: 'student15' },
    });
    assert.equal(r.status, 201);
    const o = r.body.data.order;
    assert.equal(o.items[0].price, 29);
    assert.equal(o.subtotal, 58);
    assert.equal(o.discount, 8.7);
    assert.equal(o.total, 54.3); // 58 - 8.7 + 5 shipping
  }],
  ['unknown promo code → 400', async () => {
    const r = await call('/orders', { method: 'POST', body: { ...validOrder, promoCode: 'FREE100' } });
    assert.equal(r.status, 400);
  }],
  ['too much stock → 409 and nothing reserved', async () => {
    const before = (await call('/products/6')).body.data.stock;
    const r = await call('/orders', { method: 'POST', body: { ...validOrder, items: [{ productId: 1, quantity: 1 }, { productId: 6, quantity: 10 }] } });
    assert.equal(r.status, before >= 10 ? 201 : 409);
    if (r.status === 409) {
      assert.equal((await call('/products/6')).body.data.stock, before);
    }
  }],
  ['tracking needs matching email', async () => {
    assert.equal((await call('/orders/track/VOID-7701?email=faizan@securitylab.edu')).status, 200);
    assert.equal((await call('/orders/track/VOID-7701?email=someone@else.com')).status, 404);
  }],
  ['review + newsletter validation', async () => {
    assert.equal((await call('/reviews', { method: 'POST', body: { rating: 9, comment: 'hi' } })).status, 400);
    assert.equal((await call('/reviews', { method: 'POST', body: { rating: 5, author: 'Z. Ali', comment: 'Packet tap worked first try.' } })).status, 201);
    assert.equal((await call('/newsletter/subscribe', { method: 'POST', body: { email: 'bad' } })).status, 400);
    assert.equal((await call('/newsletter/subscribe', { method: 'POST', body: { email: 'you@uni.edu' } })).status, 201);
  }],
  ['unknown route → 404 in the same error shape', async () => {
    const r = await call('/does-not-exist');
    assert.equal(r.status, 404);
    assert.equal(r.body.success, false);
  }],
  ['RateLimitGuard returns 429 after 30 writes/min', async () => {
    let last: Res;
    for (let i = 0; i < 31; i++) last = await call('/newsletter/subscribe', { method: 'POST', body: { email: `r${i}@uni.edu` } });
    assert.equal(last.status, 429);
    assert.ok(last.headers.get('retry-after'));
  }],
];

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', 'localhost');
  Logger.overrideLogger(false);

  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`  ✓ ${name}`);
    } catch (err) {
      failed++;
      console.log(`  ✗ ${name}\n      ${(err as Error).message}`);
    }
  }
  await app.close();
  console.log(`\n${tests.length - failed}/${tests.length} pipeline checks passed`);
  process.exit(failed ? 1 : 0);
}

main();
