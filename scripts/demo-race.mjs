// Concurrency demo against a running server.
//  A) 8 parallel "create request" calls from one new requester -> exactly 5 succeed (limit 5)
//  B) 5 parallel "assign to Ali" calls -> exactly 3 succeed (capacity 3), failures add no history
// Usage: npm run demo:race   (resets the seed data first)
const base = process.env.BASE_URL ?? 'http://localhost:3000/api';

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}
const login = async (email, password = 'Password123') =>
  (await api('/auth/login', { method: 'POST', body: { email, password } })).body
    .data.accessToken;

const dispatcher = await login('dispatcher@fixflow.test');
await api('/admin/reset', { method: 'POST', token: dispatcher });
const d = await login('dispatcher@fixflow.test');

const email = `race.${Date.now()}@fixflow.test`;
await api('/auth/register', {
  method: 'POST',
  body: { fullName: 'Race Demo', email, password: 'Race12345' },
});
const requester = await login(email, 'Race12345');

const body = (i) => ({
  title: `Parallel request ${i}`,
  description: 'Sent at the same time as other requests to test the limit.',
  categoryId: 1,
  building: 'Block A',
  room: `R-${i}`,
  priority: 'LOW',
});

console.log('A) 8 parallel creations by one requester (limit = 5 active)');
const created = await Promise.all(
  Array.from({ length: 8 }, (_, i) =>
    api('/requests', { method: 'POST', token: requester, body: body(i) }),
  ),
);
console.log('   status codes:', created.map((r) => r.status).join(' '));
console.log(
  '   201 count   :',
  created.filter((r) => r.status === 201).length,
  '(expected 5)',
);

const ids = created
  .filter((r) => r.status === 201)
  .map((r) => r.body.data.request.id);
console.log('\nB) 5 parallel assignments to technician Ali (capacity = 3)');
const assigned = await Promise.all(
  ids.map((id) =>
    api(`/requests/${id}/assign`, {
      method: 'POST',
      token: d,
      body: { technicianId: 2 },
    }),
  ),
);
console.log('   status codes:', assigned.map((r) => r.status).join(' '));
console.log(
  '   200 count   :',
  assigned.filter((r) => r.status === 200).length,
  '(expected 3)',
);

for (const [i, r] of assigned.entries()) {
  if (r.status === 200) continue;
  const detail = (await api(`/requests/${ids[i]}`, { token: d })).body.data;
  console.log(
    `   failed #${ids[i]}: status=${detail.request.status}, assignment=${detail.assignment}, history entries=${detail.history.length} (expected OPEN, null, 1)`,
  );
}
const ali = (await api('/dashboard', { token: d })).body.data.technicians.find(
  (t) => t.technicianId === 2,
);
console.log(
  `\nAli workload after the race: ${ali.currentWorkload}/${ali.capacity}`,
);
