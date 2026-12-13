# FixFlow – Campus Maintenance and Service Dispatch API

**Course:** Full Stack Web Development (CS-301), Fall 2026, Air University Islamabad
**Assignment:** 2 (CLO-3, GA-4)
**Student:** Faizan
**Roll number:** 241941

FixFlow is a NestJS + TypeScript REST API. Campus members submit maintenance requests, a dispatcher assigns a suitable technician, the technician records progress, and the requester confirms the work and leaves feedback. Role permissions, record ownership and status transitions are all enforced by the API.

---

## 1. Tested versions

| Tool | Version |
|---|---|
| Node.js | 24.22.3 (needs Node 20 or newer) |
| npm | 12.2.0 |
| NestJS (`@nestjs/core`, `@nestjs/common`) | 12.6.3 |
| Nest CLI | 12.0.15 |
| TypeScript | 6.0.3 |
| class-validator / class-transformer | 0.15.1 / 0.5.1 |
| @nestjs/jwt / bcryptjs | 12.0.5 / 3.0.3 |
| Vitest + Supertest (tests) | 4.1 / 7.3 |
| Newman (Postman CLI) | 6.2.3 |

OS used for testing: Ubuntu Linux.

## 2. Install, configure, seed, start, test

```bash
# 1. install dependencies (uses package-lock.json)
npm install

# 2. configuration: copy the template and put a long random JWT secret in it
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # paste into JWT_SECRET

# 3. seed command (resets storage and loads the demo data; prints the accounts)
npm run seed

# 4. start the API  ->  http://localhost:3000/api
npm run start          # or: npm run build && npm run start:prod

# 5. automated tests (48 end-to-end tests, no server needed)
npm test

# 6. Postman collection from the command line (server must be running)
npm run test:postman -- --env-var "jwtSecret=<your JWT_SECRET>"

# 7. live demos (server must be running)
npm run demo:lifecycle   # success / 401 / 400 on the instrumented route; watch the server log
npm run demo:race        # parallel requests against the capacity limits
```

### Environment variables (`.env.example`)

| Variable | Meaning | Default |
|---|---|---|
| `PORT` | HTTP port | 3000 |
| `JWT_SECRET` | HMAC secret for signing JWTs (min 32 chars). **Required.** | – |
| `JWT_EXPIRES_IN` | Token lifetime, seconds or `15m` / `1h` / `1d` | `1h` |
| `BCRYPT_ROUNDS` | bcrypt cost factor | 10 |
| `SEED_ON_START` | Load seed data when the server starts | `true` |
| `ENABLE_RESET_ENDPOINT` | Enable dispatcher-only `POST /api/admin/reset` | `false` (template sets `true`) |
| `LIFECYCLE_TRACE` | Print `[Lifecycle]` lines for `POST /api/requests` | `true` |

The app refuses to start if `JWT_SECRET` is missing or too short.

### Storage and reset behaviour

Assignment 2 uses the **in-memory** store (`InMemoryFixflowStore`).
- All data lives in the server process and is **lost when the server stops**.
- With `SEED_ON_START=true` the server loads the same seed data every time it starts, so every run begins from a known state.
- `npm run seed` runs the seed in its own process and prints the result. With in-memory storage this proves the seed is reproducible; the running server keeps its own copy.
- During a demo, a dispatcher can call `POST /api/admin/reset` to restore the seed without restarting. The Postman collection does this first.
- IDs restart from 1 after a reset, so the seeded IDs below are always the same.

## 3. Demonstration accounts (created only by the seed)

All seeded accounts use the password **`Password123`** (demo only, not a real credential).

| ID | Role | Name | Email | Supported categories |
|---|---|---|---|---|
| 1 | DISPATCHER | Sana Dispatcher | dispatcher@fixflow.test | – |
| 2 | TECHNICIAN | Ali Electrician | tech.ali@fixflow.test | 1 Electrical, 3 IT Support |
| 3 | TECHNICIAN | Bilal Plumber | tech.bilal@fixflow.test | 2 Plumbing, 4 Furniture |
| 4 | TECHNICIAN | Hamza Network | tech.hamza@fixflow.test | 3 IT Support |
| 5 | REQUESTER | Ayesha Student | ayesha@fixflow.test | – |
| 6 | REQUESTER | Usman Faculty | usman@fixflow.test | – |

Seeded categories: 1 Electrical, 2 Plumbing, 3 IT Support, 4 Furniture.

Seeded requests (created through the real service, so each has full history):

| ID | Owner | Category | Status | Technician |
|---|---|---|---|---|
| 1 | Ayesha | IT Support | OPEN | – |
| 2 | Ayesha | Plumbing | ASSIGNED | Bilal |
| 3 | Ayesha | Electrical | CLOSED (feedback 5★) | Ali |
| 4 | Usman | IT Support | IN_PROGRESS | Hamza |
| 5 | Usman | Furniture | RESOLVED | Bilal |
| 6 | Usman | Electrical | CANCELLED | – |

Public registration always creates a REQUESTER. There is no public route for creating technicians or dispatchers.

## 4. API endpoints

Base URL: `http://localhost:3000/api`. All routes except register/login need `Authorization: Bearer <token>`.

Every successful response looks like `{ "success": true, "data": ..., "requestId": "<uuid>" }`. Errors use the standard NestJS shape `{ "message", "error", "statusCode" }`. Every response has an `X-Request-Id` header.

| Method & path | Who | Purpose | Success |
|---|---|---|---|
| `POST /auth/register` | public | Register a requester | 201 |
| `POST /auth/login` | public | Get an access token | 200 |
| `GET /auth/me` | any | Current user from the token | 200 |
| `GET /categories` | any | Active categories (`?includeInactive=true` dispatcher only) | 200 |
| `POST /categories` | dispatcher | Create category | 201 |
| `PATCH /categories/:id` | dispatcher | Update / deactivate (`{"active": false}`) | 200 |
| `POST /requests` | requester | Create request | 201 |
| `GET /requests` | scoped | List with `search`, `categoryId`, `status`, `priority`, `page`, `limit` | 200 |
| `GET /requests/:id` | scoped | Details + assignment + history + feedback | 200 |
| `PATCH /requests/:id` | owner | Edit while OPEN | 200 |
| `POST /requests/:id/cancel` | owner | OPEN → CANCELLED | 200 |
| `POST /requests/:id/assign` | dispatcher | OPEN → ASSIGNED (`technicianId`) | 200 |
| `POST /requests/:id/start` | assigned technician | ASSIGNED → IN_PROGRESS | 200 |
| `POST /requests/:id/resolve` | assigned technician | IN_PROGRESS → RESOLVED (`resolutionNote`) | 200 |
| `POST /requests/:id/close` | owner | RESOLVED → CLOSED | 200 |
| `POST /requests/:id/reopen` | owner | RESOLVED → OPEN (`reason`) | 200 |
| `POST /requests/:id/feedback` | owner | Rating for a CLOSED request | 201 |
| `GET /dashboard` | any | Role-specific summary | 200 |
| `POST /admin/reset` | dispatcher | Restore seed data (if enabled) | 200 |

"Scoped" means: a requester sees only their own requests, a technician only requests currently assigned to them, a dispatcher sees all. The scope is applied before totals and pagination.

Error codes: 400 invalid input, 401 bad/missing/expired token, 403 wrong role or not your record, 404 not found, 409 duplicate / limit reached / invalid status change.

### Sample payloads

```jsonc
// POST /api/auth/register
{ "fullName": "Faizan", "email": "faizan@example.com", "password": "Secret123" }

// POST /api/auth/login  -> data.accessToken
{ "email": "ayesha@fixflow.test", "password": "Password123" }

// POST /api/categories
{ "name": "Painting", "description": "Wall painting and touch-up jobs." }

// PATCH /api/categories/5
{ "active": false }

// POST /api/requests
{
  "title": "Ceiling fan not working",
  "description": "The ceiling fan in the room does not start even at the highest setting.",
  "categoryId": 1,
  "building": "Academic Block A",
  "room": "A-12",
  "priority": "HIGH"
}

// PATCH /api/requests/7   (any subset of the create fields, not empty)
{ "room": "A-13", "priority": "MEDIUM" }

// POST /api/requests/7/assign
{ "technicianId": 2 }

// POST /api/requests/7/resolve
{ "resolutionNote": "Replaced the capacitor and tested the fan." }

// POST /api/requests/7/reopen
{ "reason": "The fan stopped again the same evening." }

// POST /api/requests/7/feedback
{ "rating": 5, "comment": "Quick and clean work." }

// GET /api/requests?search=fan&categoryId=1&status=OPEN&priority=HIGH&page=1&limit=10
```

### Business rules (summary)

- A requester can have at most **5 active** requests (anything except CLOSED/CANCELLED). This also applies to reopen.
- A technician can have at most **3** ASSIGNED + IN_PROGRESS jobs and must support the request's category.
- Allowed transitions: OPEN→ASSIGNED, OPEN→CANCELLED, ASSIGNED→IN_PROGRESS, IN_PROGRESS→RESOLVED, RESOLVED→CLOSED, RESOLVED→OPEN. Everything else returns 409. CLOSED and CANCELLED are final.
- Reopen clears the current assignment (kept in `assignmentHistory` as released) and keeps the full status history.
- Feedback: one per CLOSED request, rating integer 1–5, comment up to 500 chars. It is credited to the technician who did the final successful repair.
- Dispatcher report: per technician feedback count and average rating rounded to 2 decimals (`null` if none).
- Deactivated categories reject new requests but old requests stay.

## 5. Project structure

```
src/
  main.ts, bootstrap.ts, app.module.ts, seed.ts (seed command)
  config/env.validation.ts         typed + validated environment
  common/                          decorators, pipes, middleware, interceptors, lifecycle tracer, enums
  storage/                         FIXFLOW_STORE token, FixflowStore contract, InMemoryFixflowStore, StorageModule
  users/                           UsersModule (UsersService: accounts, bcrypt)
  auth/                            AuthModule (register/login, JwtAuthGuard, RolesGuard)
  categories/                      CategoriesModule
  requests/                        RequestsModule (service rules, status transitions, access policy)
  reports/                         ReportsModule (GET /dashboard)
  seed/                            SeedModule (seed data, seed service, reset endpoint)
test/                              e2e tests (Vitest + Supertest) and the fake storage implementation
postman/                           Postman collection, environment template, generator script
scripts/                           live demo scripts (lifecycle, concurrency)
evidence/                          captured test output and logs
docs/ARCHITECTURE.md               architecture, lifecycle, storage replacement, concurrency (2 pages)
```

## 6. Tests and evidence

- `npm test` runs 48 end-to-end tests that cover every acceptance scenario of the assignment (`test/*.e2e-spec.ts`). Each test file starts its own app with fresh seeded storage.
- `postman/FixFlow.postman_collection.json` has 101 requests in 11 folders with status-code and response checks. Variables: `baseUrl`, `demoPassword`, `jwtSecret` (environment) and tokens/IDs (collection variables, filled during the run). Import both files into Postman, select the environment, paste your `JWT_SECRET` into `jwtSecret` (only used to build an expired token), then run the collection in order.
- `evidence/` contains the captured output of the e2e tests, the Newman run, the lifecycle logs for success/401/400, and the concurrency demo.

## 7. Known limitations

- In-memory storage: data is lost on restart (by design for Assignment 2; Assignment 3 replaces the binding with PostgreSQL).
- The in-memory transaction queue gives safe check-and-update only inside **one** Node.js process. Running several instances would need database transactions/locks.
- Refresh tokens and logout/revocation are not implemented (optional in the brief). A token stays valid until it expires.
- Reassigning an ASSIGNED request to another technician is not supported (outside the required scope).
- No rate limiting on login.

## 8. Acknowledgements

- Framework and library documentation: docs.nestjs.com (custom providers, validation, guards, interceptors, request lifecycle), class-validator, jsonwebtoken, bcryptjs.
- Project skeleton generated with the Nest CLI (`nest new`).
- AI assistance (Kiro AI coding assistant) was used while writing and testing this project. I have reviewed the code and can explain and change every part of it.
