// Sends 3 requests to the instrumented route POST /api/requests:
//   1) success (201)   2) no token (401)   3) invalid body (400)
// Watch the SERVER terminal for the [Lifecycle] and [HTTP] lines.
// Usage: npm run demo:lifecycle   (server must be running)
const base = process.env.BASE_URL ?? 'http://localhost:3000/api';

async function call(label, path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  console.log(
    `${label.padEnd(28)} -> ${res.status}  X-Request-Id: ${res.headers.get('x-request-id')}`,
  );
  return json;
}

const login = await call('login ayesha', '/auth/login', {
  method: 'POST',
  body: { email: 'ayesha@fixflow.test', password: 'Password123' },
});
const token = login.data.accessToken;

console.log('\nInstrumented route: POST /api/requests');
await call('1) success', '/requests', {
  method: 'POST',
  token,
  body: {
    title: 'Lifecycle demo request',
    description:
      'Created by the lifecycle demo script to show the full pipeline.',
    categoryId: 3,
    building: 'CS Block',
    room: 'Lab 1',
    priority: 'LOW',
  },
});
await call('2) authentication failure', '/requests', {
  method: 'POST',
  body: { title: 'x' },
});
await call('3) validation failure', '/requests', {
  method: 'POST',
  token,
  body: { title: 'x', hacker: true },
});
console.log(
  '\nNow look at the server terminal for the [Lifecycle] trace of each request ID.',
);
