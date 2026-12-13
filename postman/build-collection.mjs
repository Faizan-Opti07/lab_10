// Generates FixFlow.postman_collection.json and FixFlow.postman_environment.json.
// Run: node postman/build-collection.mjs
// The collection is meant to be run top-to-bottom (Postman Runner or `npm run test:postman`).
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const json = (o) => JSON.stringify(o, null, 2);

/** One request item with status + extra checks. */
function req(
  name,
  method,
  path,
  { token, body, status, tests = [], prerequest = [], headers = [] } = {},
) {
  const header = [...headers];
  if (token)
    header.push({ key: 'Authorization', value: `Bearer {{${token}}}` });
  if (body !== undefined)
    header.push({ key: 'Content-Type', value: 'application/json' });
  const [rawPath, query] = path.split('?');
  const url = {
    raw: `{{baseUrl}}${path}`,
    host: ['{{baseUrl}}'],
    path: rawPath.split('/').filter(Boolean),
  };
  if (query)
    url.query = query.split('&').map((kv) => {
      const [key, value = ''] = kv.split('=');
      return { key, value };
    });

  const exec = [
    `pm.test('status is ${status}', () => pm.response.to.have.status(${status}));`,
    `pm.test('has X-Request-Id header', () => pm.expect(pm.response.headers.get('X-Request-Id')).to.match(/^[0-9a-f-]{36}$/));`,
    'const res = pm.response.json();',
    status < 300
      ? `pm.test('success envelope', () => { pm.expect(res.success).to.eql(true); pm.expect(res.requestId).to.eql(pm.response.headers.get('X-Request-Id')); });`
      : `pm.test('error is not wrapped as success', () => { pm.expect(res.success).to.be.undefined; pm.expect(res.statusCode).to.eql(${status}); });`,
    ...tests,
  ];
  const item = {
    name: `${name}  [${status}]`,
    event: [{ listen: 'test', script: { type: 'text/javascript', exec } }],
    request: { method, header, url },
  };
  if (prerequest.length)
    item.event.unshift({
      listen: 'prerequest',
      script: { type: 'text/javascript', exec: prerequest },
    });
  if (body !== undefined)
    item.request.body = {
      mode: 'raw',
      raw: typeof body === 'string' ? body : json(body),
    };
  return item;
}

const folder = (name, item, description) => ({ name, description, item });
const save = (variable, expr) =>
  `pm.collectionVariables.set('${variable}', ${expr});`;
const check = (title, expr) =>
  `pm.test(${JSON.stringify(title)}, () => { ${expr} });`;

const login = (who, email, variable) =>
  req(`Login ${who}`, 'POST', '/auth/login', {
    body: { email, password: '{{demoPassword}}' },
    status: 200,
    tests: [
      save(variable, 'res.data.accessToken'),
      check(
        'role returned',
        `pm.expect(res.data.user).to.have.property('role');`,
      ),
    ],
  });

/** Raw JSON body with an unquoted numeric {{catId}} variable. */
const withCat = (o) =>
  json({ ...o, categoryId: '__CAT__' }).replace('"__CAT__"', '{{catId}}');

const NOTE = 'Replaced the faulty part and tested it on site.';
const itRequest = (n) => ({
  title: `Lab PC ${n} not booting`,
  description:
    'The computer shows a black screen and does not boot into Windows.',
  categoryId: 3,
  building: 'CS Block',
  room: `Lab ${n}`,
  priority: 'MEDIUM',
});

const collection = {
  info: {
    name: 'FixFlow API - Faizan (241941)',
    description:
      'FixFlow Campus Maintenance API (Assignment 2, CS-301). Run the folders in order with the Collection Runner. ' +
      'Folder 00 resets the seeded data so the run is repeatable. Every request checks the status code, X-Request-Id and envelope.',
    schema:
      'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'dispatcherToken', value: '' },
    { key: 'ayeshaToken', value: '' },
    { key: 'usmanToken', value: '' },
    { key: 'aliToken', value: '' },
    { key: 'bilalToken', value: '' },
    { key: 'hamzaToken', value: '' },
    { key: 'newToken', value: '' },
    { key: 'expiredToken', value: '' },
    { key: 'flowId', value: '' },
    { key: 'lim1', value: '' },
    { key: 'lim2', value: '' },
    { key: 'lim3', value: '' },
    { key: 'lim4', value: '' },
    { key: 'lim5', value: '' },
    { key: 'lim6', value: '' },
    { key: 'catId', value: '' },
    { key: 'allTotal', value: '' },
  ],
  item: [
    folder(
      '00 Setup - reset seed data and log in',
      [
        login('dispatcher', 'dispatcher@fixflow.test', 'dispatcherToken'),
        req('Reset seeded data (dispatcher only)', 'POST', '/admin/reset', {
          token: 'dispatcherToken',
          status: 200,
          tests: [
            check(
              '6 seeded users',
              'pm.expect(res.data.users).to.have.length(6);',
            ),
          ],
        }),
        login('dispatcher again', 'dispatcher@fixflow.test', 'dispatcherToken'),
        login('requester Ayesha', 'ayesha@fixflow.test', 'ayeshaToken'),
        login('requester Usman', 'usman@fixflow.test', 'usmanToken'),
        login('technician Ali', 'tech.ali@fixflow.test', 'aliToken'),
        login('technician Bilal', 'tech.bilal@fixflow.test', 'bilalToken'),
        login('technician Hamza', 'tech.hamza@fixflow.test', 'hamzaToken'),
      ],
      'Restores the seed (6 users, 4 categories, 6 requests) and stores one token per demo account.',
    ),

    folder('01 Registration and login', [
      req(
        'Register requester (email is normalized)',
        'POST',
        '/auth/register',
        {
          body: {
            fullName: 'Faizan Demo',
            email: '  Faizan.Demo@FixFlow.TEST ',
            password: 'Secret123',
          },
          status: 201,
          tests: [
            check(
              'role is REQUESTER',
              "pm.expect(res.data.role).to.eql('REQUESTER');",
            ),
            check(
              'email normalized',
              "pm.expect(res.data.email).to.eql('faizan.demo@fixflow.test');",
            ),
            check(
              'no password or hash returned',
              'pm.expect(pm.response.text()).to.not.match(/password|Secret123/i);',
            ),
          ],
        },
      ),
      req('Reject duplicate email (different case)', 'POST', '/auth/register', {
        body: {
          fullName: 'Faizan Again',
          email: 'FAIZAN.DEMO@fixflow.test',
          password: 'Secret123',
        },
        status: 409,
      }),
      req('Reject role escalation (role field)', 'POST', '/auth/register', {
        body: {
          fullName: 'Sneaky User',
          email: 'sneaky@fixflow.test',
          password: 'Secret123',
          role: 'DISPATCHER',
        },
        status: 400,
        tests: [
          check(
            'role rejected',
            "pm.expect(JSON.stringify(res.message)).to.include('property role should not exist');",
          ),
        ],
      }),
      req('Reject weak password', 'POST', '/auth/register', {
        body: {
          fullName: 'Weak Password',
          email: 'weak@fixflow.test',
          password: 'abcdefgh',
        },
        status: 400,
      }),
      req('Login new requester', 'POST', '/auth/login', {
        body: { email: 'faizan.demo@fixflow.test', password: 'Secret123' },
        status: 200,
        tests: [
          save('newToken', 'res.data.accessToken'),
          check(
            'token has 3 parts',
            "pm.expect(res.data.accessToken.split('.')).to.have.length(3);",
          ),
        ],
      }),
      req('Reject incorrect password', 'POST', '/auth/login', {
        body: { email: 'faizan.demo@fixflow.test', password: 'WrongPass1' },
        status: 401,
      }),
    ]),

    folder('02 Tokens and access control', [
      req('Reject missing token', 'GET', '/requests', { status: 401 }),
      req('Reject invalid token', 'GET', '/requests', {
        headers: [
          { key: 'Authorization', value: 'Bearer this.is.not-a-valid-token' },
        ],
        status: 401,
      }),
      req('Reject expired token', 'GET', '/requests', {
        token: 'expiredToken',
        status: 401,
        prerequest: [
          '// Builds an HS256 token that expired 1 minute ago, signed with {{jwtSecret}} from the environment.',
          "const cj = require('crypto-js');",
          "const b64 = (w) => cj.enc.Base64.stringify(w).replace(/=+$/, '').replace(/\\+/g, '-').replace(/\\//g, '_');",
          'const now = Math.floor(Date.now() / 1000);',
          "const head = b64(cj.enc.Utf8.parse(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));",
          "const body = b64(cj.enc.Utf8.parse(JSON.stringify({ sub: 5, role: 'REQUESTER', iat: now - 3600, exp: now - 60 })));",
          "const sig = b64(cj.HmacSHA256(head + '.' + body, pm.environment.get('jwtSecret') || 'unset'));",
          "pm.collectionVariables.set('expiredToken', head + '.' + body + '.' + sig);",
        ],
        tests: [
          check(
            'message says expired (needs jwtSecret in environment)',
            'pm.expect(res.message).to.match(/expired/i);',
          ),
        ],
      }),
      req(
        'Requester cannot assign (cross-role)',
        'POST',
        '/requests/1/assign',
        { token: 'ayeshaToken', body: { technicianId: 2 }, status: 403 },
      ),
      req('Technician cannot create requests', 'POST', '/requests', {
        token: 'aliToken',
        body: itRequest(0),
        status: 403,
      }),
      req('Dispatcher cannot act as requester', 'POST', '/requests', {
        token: 'dispatcherToken',
        body: itRequest(0),
        status: 403,
      }),
      req('Technician cannot close requests', 'POST', '/requests/5/close', {
        token: 'bilalToken',
        status: 403,
      }),
      req("Ayesha cannot read Usman's request #4", 'GET', '/requests/4', {
        token: 'ayeshaToken',
        status: 403,
      }),
      req("Ayesha cannot edit Usman's request #4", 'PATCH', '/requests/4', {
        token: 'ayeshaToken',
        body: { title: 'Hijacked title' },
        status: 403,
      }),
      req(
        'Technician cannot read unassigned request #4',
        'GET',
        '/requests/4',
        { token: 'aliToken', status: 403 },
      ),
      req('Missing request returns 404', 'GET', '/requests/9999', {
        token: 'dispatcherToken',
        status: 404,
      }),
    ]),

    folder(
      '03 Full workflow OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED',
      [
        req('List active categories', 'GET', '/categories', {
          token: 'ayeshaToken',
          status: 200,
          tests: [
            check(
              '4 seeded categories',
              "pm.expect(res.data.map(c => c.name)).to.eql(['Electrical','Plumbing','IT Support','Furniture']);",
            ),
          ],
        }),
        req('Ayesha creates a request', 'POST', '/requests', {
          token: 'ayeshaToken',
          status: 201,
          body: {
            title: 'Ceiling fan not working',
            description:
              'The ceiling fan in the room does not start even at the highest setting.',
            categoryId: 1,
            building: 'Academic Block A',
            room: 'A-12',
            priority: 'HIGH',
          },
          tests: [
            save('flowId', 'res.data.request.id'),
            check(
              'status OPEN, owner from token',
              "pm.expect(res.data.request.status).to.eql('OPEN'); pm.expect(res.data.request.requesterId).to.eql(5);",
            ),
            check(
              'creation event in history',
              "pm.expect(res.data.history[0].toStatus).to.eql('OPEN');",
            ),
          ],
        }),
        req('Dispatcher assigns Ali', 'POST', '/requests/{{flowId}}/assign', {
          token: 'dispatcherToken',
          body: { technicianId: 2 },
          status: 200,
          tests: [
            check(
              'ASSIGNED to Ali',
              "pm.expect(res.data.request.status).to.eql('ASSIGNED'); pm.expect(res.data.assignment.technicianId).to.eql(2);",
            ),
          ],
        }),
        req('Ali starts work', 'POST', '/requests/{{flowId}}/start', {
          token: 'aliToken',
          status: 200,
          tests: [
            check(
              'IN_PROGRESS',
              "pm.expect(res.data.request.status).to.eql('IN_PROGRESS');",
            ),
          ],
        }),
        req(
          'Ali resolves with a note',
          'POST',
          '/requests/{{flowId}}/resolve',
          {
            token: 'aliToken',
            body: { resolutionNote: NOTE },
            status: 200,
            tests: [
              check(
                'RESOLVED',
                "pm.expect(res.data.request.status).to.eql('RESOLVED');",
              ),
            ],
          },
        ),
        req('Ayesha confirms (close)', 'POST', '/requests/{{flowId}}/close', {
          token: 'ayeshaToken',
          status: 200,
          tests: [
            check(
              'CLOSED',
              "pm.expect(res.data.request.status).to.eql('CLOSED');",
            ),
            check(
              'full history',
              "pm.expect(res.data.history.map(h => h.toStatus)).to.eql(['OPEN','ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED']);",
            ),
          ],
        }),
        req(
          'Ayesha submits feedback',
          'POST',
          '/requests/{{flowId}}/feedback',
          {
            token: 'ayeshaToken',
            body: { rating: 4, comment: 'Fixed the same day.' },
            status: 201,
            tests: [
              check(
                'attributed to Ali',
                'pm.expect(res.data.technicianId).to.eql(2);',
              ),
            ],
          },
        ),
        req('Ayesha dashboard counts', 'GET', '/dashboard', {
          token: 'ayeshaToken',
          status: 200,
          tests: [
            check(
              '2 CLOSED (seed + new), 4 total',
              'pm.expect(res.data.byStatus.CLOSED).to.eql(2); pm.expect(res.data.totalRequests).to.eql(4);',
            ),
          ],
        }),
        req('Dispatcher dashboard: Ali rating', 'GET', '/dashboard', {
          token: 'dispatcherToken',
          status: 200,
          tests: [
            check(
              'Ali 2 feedback, average 4.5',
              'const ali = res.data.technicians.find(t => t.technicianId === 2); pm.expect(ali.feedbackCount).to.eql(2); pm.expect(ali.averageRating).to.eql(4.5);',
            ),
          ],
        }),
        req('Ali dashboard workload', 'GET', '/dashboard', {
          token: 'aliToken',
          status: 200,
          tests: [
            check(
              'workload 0 of 3',
              'pm.expect(res.data.currentWorkload).to.eql(0); pm.expect(res.data.capacity).to.eql(3);',
            ),
          ],
        }),
      ],
    ),

    folder('04 Validation errors', [
      req('Short description', 'POST', '/requests', {
        token: 'ayeshaToken',
        body: { ...itRequest(1), description: 'too short' },
        status: 400,
      }),
      req('Unknown body field', 'POST', '/requests', {
        token: 'ayeshaToken',
        body: { ...itRequest(1), urgent: true },
        status: 400,
        tests: [
          check(
            'names the field',
            "pm.expect(JSON.stringify(res.message)).to.include('property urgent should not exist');",
          ),
        ],
      }),
      req('Prohibited field status', 'POST', '/requests', {
        token: 'ayeshaToken',
        body: { ...itRequest(1), status: 'CLOSED' },
        status: 400,
      }),
      req('Invalid priority enum', 'POST', '/requests', {
        token: 'ayeshaToken',
        body: { ...itRequest(1), priority: 'URGENT' },
        status: 400,
      }),
      req('Malformed route ID (abc)', 'GET', '/requests/abc', {
        token: 'dispatcherToken',
        status: 400,
      }),
      req('Malformed route ID (1.5)', 'GET', '/requests/1.5', {
        token: 'dispatcherToken',
        status: 400,
      }),
      req('Invalid status filter', 'GET', '/requests?status=DONE', {
        token: 'dispatcherToken',
        status: 400,
      }),
      req('Invalid pagination limit=51', 'GET', '/requests?limit=51', {
        token: 'dispatcherToken',
        status: 400,
      }),
      req('Invalid pagination page=0', 'GET', '/requests?page=0', {
        token: 'dispatcherToken',
        status: 400,
      }),
      req('Invalid pagination page=1.5', 'GET', '/requests?page=1.5', {
        token: 'dispatcherToken',
        status: 400,
      }),
      req('Empty PATCH body', 'PATCH', '/requests/1', {
        token: 'ayeshaToken',
        body: {},
        status: 400,
      }),
      req('PATCH with prohibited requesterId', 'PATCH', '/requests/1', {
        token: 'ayeshaToken',
        body: { requesterId: 6 },
        status: 400,
      }),
    ]),

    folder('05 Limits: active requests, technician capacity, categories', [
      ...[1, 2, 3, 4, 5].map((n) =>
        req(`New requester creates request #${n}`, 'POST', '/requests', {
          token: 'newToken',
          body: itRequest(n),
          status: 201,
          tests: [save(`lim${n}`, 'res.data.request.id')],
        }),
      ),
      req('Reject sixth active request', 'POST', '/requests', {
        token: 'newToken',
        body: itRequest(6),
        status: 409,
        tests: [
          check('limit message', 'pm.expect(res.message).to.match(/limit/i);'),
        ],
      }),
      req('Assign #1 to Ali', 'POST', '/requests/{{lim1}}/assign', {
        token: 'dispatcherToken',
        body: { technicianId: 2 },
        status: 200,
      }),
      req('Assign #2 to Ali', 'POST', '/requests/{{lim2}}/assign', {
        token: 'dispatcherToken',
        body: { technicianId: 2 },
        status: 200,
      }),
      req('Assign #3 to Ali', 'POST', '/requests/{{lim3}}/assign', {
        token: 'dispatcherToken',
        body: { technicianId: 2 },
        status: 200,
      }),
      req(
        'Reject 4th concurrent job for Ali',
        'POST',
        '/requests/{{lim4}}/assign',
        {
          token: 'dispatcherToken',
          body: { technicianId: 2 },
          status: 409,
          tests: [
            check(
              'capacity message',
              'pm.expect(res.message).to.match(/maximum 3/);',
            ),
          ],
        },
      ),
      req(
        'Reject unsupported category (Bilal has no IT)',
        'POST',
        '/requests/{{lim4}}/assign',
        {
          token: 'dispatcherToken',
          body: { technicianId: 3 },
          status: 409,
          tests: [
            check(
              'category message',
              'pm.expect(res.message).to.match(/does not support category/);',
            ),
          ],
        },
      ),
      req('Failed assignments added no history', 'GET', '/requests/{{lim4}}', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          check(
            'still OPEN with 1 history entry',
            "pm.expect(res.data.request.status).to.eql('OPEN'); pm.expect(res.data.history).to.have.length(1); pm.expect(res.data.assignment).to.eql(null);",
          ),
        ],
      }),
    ]),

    folder('06 Status rules', [
      req('Reject resolve before start', 'POST', '/requests/{{lim1}}/resolve', {
        token: 'aliToken',
        body: { resolutionNote: NOTE },
        status: 409,
      }),
      req(
        'Reject unassigned technician (Hamza) starting',
        'POST',
        '/requests/{{lim1}}/start',
        { token: 'hamzaToken', status: 403 },
      ),
      req('Reject edit after assignment', 'PATCH', '/requests/{{lim1}}', {
        token: 'newToken',
        body: { room: 'Lab 99' },
        status: 409,
      }),
      req(
        'Reject cancel after assignment',
        'POST',
        '/requests/{{lim1}}/cancel',
        { token: 'newToken', status: 409 },
      ),
      req('Owner edits an OPEN request', 'PATCH', '/requests/{{lim5}}', {
        token: 'newToken',
        body: { room: '  Lab 50  ', priority: 'HIGH' },
        status: 200,
        tests: [
          check(
            'trimmed + still OPEN',
            "pm.expect(res.data.request.room).to.eql('Lab 50'); pm.expect(res.data.request.status).to.eql('OPEN');",
          ),
        ],
      }),
    ]),

    folder('07 Reopen', [
      req(
        'Owner cancels OPEN #5 (now 4 active)',
        'POST',
        '/requests/{{lim5}}/cancel',
        {
          token: 'newToken',
          status: 200,
          tests: [
            check(
              'CANCELLED',
              "pm.expect(res.data.request.status).to.eql('CANCELLED');",
            ),
          ],
        },
      ),
      req('Ali starts #1', 'POST', '/requests/{{lim1}}/start', {
        token: 'aliToken',
        status: 200,
      }),
      req('Ali resolves #1', 'POST', '/requests/{{lim1}}/resolve', {
        token: 'aliToken',
        body: { resolutionNote: NOTE },
        status: 200,
      }),
      req(
        'Reject reopen with short reason',
        'POST',
        '/requests/{{lim1}}/reopen',
        { token: 'newToken', body: { reason: 'again' }, status: 400 },
      ),
      req(
        'Owner reopens #1 with a reason',
        'POST',
        '/requests/{{lim1}}/reopen',
        {
          token: 'newToken',
          body: { reason: 'The PC stopped booting again today.' },
          status: 200,
          tests: [
            check(
              'OPEN, assignment cleared',
              "pm.expect(res.data.request.status).to.eql('OPEN'); pm.expect(res.data.request.assignedTechnicianId).to.eql(null); pm.expect(res.data.assignment).to.eql(null);",
            ),
            check(
              'history retained',
              "pm.expect(res.data.history.map(h => h.toStatus)).to.eql(['OPEN','ASSIGNED','IN_PROGRESS','RESOLVED','OPEN']);",
            ),
            check(
              'old assignment kept as released',
              'pm.expect(res.data.assignmentHistory[0].releasedAt).to.not.eql(null);',
            ),
          ],
        },
      ),
      req('Owner creates #6 (back to 5 active)', 'POST', '/requests', {
        token: 'newToken',
        body: itRequest(6),
        status: 201,
        tests: [save('lim6', 'res.data.request.id')],
      }),
      req('Ali starts #2', 'POST', '/requests/{{lim2}}/start', {
        token: 'aliToken',
        status: 200,
      }),
      req('Ali resolves #2', 'POST', '/requests/{{lim2}}/resolve', {
        token: 'aliToken',
        body: { resolutionNote: NOTE },
        status: 200,
      }),
      req(
        'Reject reopen over the 5-active limit',
        'POST',
        '/requests/{{lim2}}/reopen',
        {
          token: 'newToken',
          body: { reason: 'Owner already has five active requests.' },
          status: 409,
          tests: [
            check(
              'limit message',
              'pm.expect(res.message).to.match(/limit/i);',
            ),
          ],
        },
      ),
    ]),

    folder('08 Feedback and rating attribution', [
      req(
        'Reject early feedback (RESOLVED, not CLOSED)',
        'POST',
        '/requests/{{lim2}}/feedback',
        { token: 'newToken', body: { rating: 5 }, status: 409 },
      ),
      req(
        'Dispatcher reassigns reopened #1 to Hamza',
        'POST',
        '/requests/{{lim1}}/assign',
        { token: 'dispatcherToken', body: { technicianId: 4 }, status: 200 },
      ),
      req('Hamza starts #1', 'POST', '/requests/{{lim1}}/start', {
        token: 'hamzaToken',
        status: 200,
      }),
      req('Hamza resolves #1', 'POST', '/requests/{{lim1}}/resolve', {
        token: 'hamzaToken',
        body: { resolutionNote: 'Replaced the power supply unit of the PC.' },
        status: 200,
      }),
      req('Owner closes #1', 'POST', '/requests/{{lim1}}/close', {
        token: 'newToken',
        status: 200,
      }),
      req('Reject rating 6', 'POST', '/requests/{{lim1}}/feedback', {
        token: 'newToken',
        body: { rating: 6 },
        status: 400,
      }),
      req(
        'Reject feedback on another user request',
        'POST',
        '/requests/{{lim1}}/feedback',
        { token: 'ayeshaToken', body: { rating: 1 }, status: 403 },
      ),
      req('Owner submits feedback', 'POST', '/requests/{{lim1}}/feedback', {
        token: 'newToken',
        body: { rating: 3 },
        status: 201,
        tests: [
          check(
            'attributed to final technician Hamza',
            'pm.expect(res.data.technicianId).to.eql(4);',
          ),
        ],
      }),
      req('Reject duplicate feedback', 'POST', '/requests/{{lim1}}/feedback', {
        token: 'newToken',
        body: { rating: 4 },
        status: 409,
      }),
      req('Dispatcher report: ratings', 'GET', '/dashboard', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          check(
            'Hamza 1 feedback avg 3',
            'const h = res.data.technicians.find(t => t.technicianId === 4); pm.expect(h.feedbackCount).to.eql(1); pm.expect(h.averageRating).to.eql(3);',
          ),
          check(
            'Ali unchanged (2, 4.5)',
            'const a = res.data.technicians.find(t => t.technicianId === 2); pm.expect(a.feedbackCount).to.eql(2); pm.expect(a.averageRating).to.eql(4.5);',
          ),
          check(
            'Bilal has no feedback -> null',
            'const b = res.data.technicians.find(t => t.technicianId === 3); pm.expect(b.averageRating).to.eql(null);',
          ),
        ],
      }),
    ]),

    folder('09 Search, filters, pagination, categories', [
      req('Search is case-insensitive', 'GET', '/requests?search=PIPE', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          check(
            'finds Leaking pipe',
            "pm.expect(res.data.items.map(r => r.title)).to.eql(['Leaking pipe under sink']);",
          ),
        ],
      }),
      req(
        'Search + category + status + priority',
        'GET',
        '/requests?search=lab&categoryId=3&status=IN_PROGRESS&priority=HIGH',
        {
          token: 'dispatcherToken',
          status: 200,
          tests: [
            check(
              'one match',
              "pm.expect(res.data.pagination.totalItems).to.eql(1); pm.expect(res.data.items[0].title).to.eql('Lab network is down');",
            ),
          ],
        },
      ),
      req('All requests (count)', 'GET', '/requests?limit=50', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          save('allTotal', 'res.data.pagination.totalItems'),
          check(
            'newest first, id tie-breaker',
            'const s = [...res.data.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id); pm.expect(res.data.items.map(r => r.id)).to.eql(s.map(r => r.id));',
          ),
        ],
      }),
      req('Pagination page 2, limit 3', 'GET', '/requests?page=2&limit=3', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          check(
            'pagination totals',
            "const t = Number(pm.collectionVariables.get('allTotal')); pm.expect(res.data.pagination).to.eql({ page: 2, limit: 3, totalItems: t, totalPages: Math.ceil(t / 3) }); pm.expect(res.data.items).to.have.length(3);",
          ),
        ],
      }),
      req('Default page=1 limit=10', 'GET', '/requests', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          check(
            'defaults',
            'pm.expect(res.data.pagination.page).to.eql(1); pm.expect(res.data.pagination.limit).to.eql(10);',
          ),
        ],
      }),
      req('Ayesha sees only her requests', 'GET', '/requests', {
        token: 'ayeshaToken',
        status: 200,
        tests: [
          check(
            'scoped to requester 5',
            'pm.expect(res.data.pagination.totalItems).to.eql(4); pm.expect(res.data.items.every(r => r.requesterId === 5)).to.eql(true);',
          ),
        ],
      }),
      req(
        'Usman cannot find Ayesha pipe request',
        'GET',
        '/requests?search=pipe',
        {
          token: 'usmanToken',
          status: 200,
          tests: [
            check(
              'zero',
              'pm.expect(res.data.pagination.totalItems).to.eql(0);',
            ),
          ],
        },
      ),
      req('Request details with history', 'GET', '/requests/3', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          check(
            'history chronological',
            "pm.expect(res.data.history.map(h => h.toStatus)).to.eql(['OPEN','ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED']);",
          ),
        ],
      }),
      req('Dispatcher creates category', 'POST', '/categories', {
        token: 'dispatcherToken',
        body: {
          name: 'Painting',
          description: 'Wall painting and touch-up jobs.',
        },
        status: 201,
        tests: [
          save('catId', 'res.data.id'),
          check('active', 'pm.expect(res.data.active).to.eql(true);'),
        ],
      }),
      req('Reject duplicate category name', 'POST', '/categories', {
        token: 'dispatcherToken',
        body: { name: 'painting', description: 'Duplicate category name.' },
        status: 409,
      }),
      req('Usman creates request in Painting', 'POST', '/requests', {
        token: 'usmanToken',
        status: 201,
        body: withCat({
          title: 'Wall paint peeling',
          description:
            'Paint is peeling off the corridor wall near the stairs.',
          building: 'Admin Block',
          room: 'Corridor 1',
          priority: 'LOW',
        }),
      }),
      req('Dispatcher deactivates Painting', 'PATCH', '/categories/{{catId}}', {
        token: 'dispatcherToken',
        body: { active: false },
        status: 200,
        tests: [check('inactive', 'pm.expect(res.data.active).to.eql(false);')],
      }),
      req('Active list hides Painting', 'GET', '/categories', {
        token: 'usmanToken',
        status: 200,
        tests: [check('only 4', 'pm.expect(res.data).to.have.length(4);')],
      }),
      req('Reject new request in inactive category', 'POST', '/requests', {
        token: 'usmanToken',
        status: 400,
        body: withCat({
          title: 'Door paint scratched',
          description: 'The paint on the office door is badly scratched.',
          building: 'Admin Block',
          room: 'Room 3',
          priority: 'LOW',
        }),
      }),
      req(
        'Historical request still listed',
        'GET',
        '/requests?categoryId={{catId}}',
        {
          token: 'dispatcherToken',
          status: 200,
          tests: [
            check(
              '1 historical',
              'pm.expect(res.data.pagination.totalItems).to.eql(1);',
            ),
          ],
        },
      ),
    ]),

    folder('10 Reset seeded data', [
      req('Requester cannot reset', 'POST', '/admin/reset', {
        token: 'ayeshaToken',
        status: 403,
      }),
      req('Dispatcher resets', 'POST', '/admin/reset', {
        token: 'dispatcherToken',
        status: 200,
      }),
      req('Back to 6 seeded requests', 'GET', '/requests?limit=50', {
        token: 'dispatcherToken',
        status: 200,
        tests: [
          check(
            '6 requests',
            'pm.expect(res.data.pagination.totalItems).to.eql(6);',
          ),
        ],
      }),
    ]),
  ],
};

const environment = {
  name: 'FixFlow Local (template)',
  values: [
    {
      key: 'baseUrl',
      value: 'http://localhost:3000/api',
      type: 'default',
      enabled: true,
    },
    {
      key: 'demoPassword',
      value: 'Password123',
      type: 'default',
      enabled: true,
    },
    {
      key: 'jwtSecret',
      value: 'paste-the-JWT_SECRET-from-your-.env-here',
      type: 'secret',
      enabled: true,
    },
  ],
  _postman_variable_scope: 'environment',
};

writeFileSync(
  join(here, 'FixFlow.postman_collection.json'),
  json(collection) + '\n',
);
writeFileSync(
  join(here, 'FixFlow.postman_environment.json'),
  json(environment) + '\n',
);
const count = collection.item.reduce((n, f) => n + f.item.length, 0);
console.log(`Wrote ${count} requests in ${collection.item.length} folders`);
