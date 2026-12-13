# FixFlow – Architecture and Request Lifecycle

Faizan, 241941 – CS-301 Assignment 2

## 1. Modules and dependency injection

| Module | Provides | Imports |
|---|---|---|
| `StorageModule` | `FIXFLOW_STORE` → `InMemoryFixflowStore` (exported) | – |
| `UsersModule` | `UsersService` (accounts, bcrypt) | Storage |
| `AuthModule` | `AuthService`, `AuthController`, global `JwtAuthGuard` + `RolesGuard` (`APP_GUARD`), `JwtModule` | Users, Common |
| `CategoriesModule` | `CategoriesService`, `CategoriesController` | Storage |
| `RequestsModule` | `RequestsService`, `RequestAccessPolicy`, `RequestsController` | Storage, Common |
| `ReportsModule` | `ReportsService`, `ReportsController` (`/dashboard`) | Storage |
| `SeedModule` | `SeedService`, `SeedOnStartup`, reset endpoint | Storage, Users, Categories, Requests |
| `CommonModule` | `LifecycleTracer` | – |

Controllers only map HTTP to service calls and set status codes. All rules (ownership, limits, capacity, transitions) are in services. Every class is created by Nest through constructor injection; nothing is created with `new` in the business code. Services hold no per-request state: the caller (`AuthenticatedUser`) and the filters are passed as method arguments.

**Custom token.** `FIXFLOW_STORE` is a `Symbol` in `storage/fixflow-store.contract.ts`, next to the typed `FixflowStore` interface. Services inject it with `@Inject(FIXFLOW_STORE) store: FixflowStore`. They never import `InMemoryFixflowStore`.

**Storage replacement.** `test/storage-replacement.e2e-spec.ts` shows this in two ways, with no change to service code:
1. The whole app runs on `RecordingFakeStore` via `overrideProvider(FIXFLOW_STORE).useValue(fake)`. The test checks `driver === 'recording-fake'` and the list of storage calls made by the services.
2. `CategoriesService` is built with a tiny hand-written object bound to the token (`useValue: { listCategories: async () => [...] }`).

Assignment 3 swaps the binding in `StorageModule` to a PostgreSQL implementation in the same way.

## 2. Validation

- A global `AppValidationPipe` (subclass of `ValidationPipe`) runs with `transform`, `whitelist`, `forbidNonWhitelisted`. Unknown fields such as `role`, `status` or `requesterId` give 400.
- DTOs trim text before checking length (`@Trim()`), so whitespace-only values fail. Passwords are never trimmed.
- Query numbers are converted explicitly by `@ToStrictInt()`. Only plain digits are converted, so `1.5`, `abc`, `1e2` stay strings and fail `@IsInt()`. Ranges: `page ≥ 1`, `1 ≤ limit ≤ 50`.
- Route IDs use `ParseIdPipe` (a stricter `ParseIntPipe`: positive whole numbers only). The global pipe skips route params, so `ParseIdPipe` sees the raw text.
- Update DTOs use the same rules as create. `NonEmptyBodyPipe` rejects `{}`.

## 3. Lifecycle of the instrumented route `POST /api/requests`

Bindings on this route: 1 middleware (global), 2 guards (global), 2 interceptors (1 global, 1 route-scoped `@UseInterceptors`), 1 pipe (global `ValidationPipe`). The `[Lifecycle]` lines come from these components when `LIFECYCLE_TRACE=true`. Captured output: `evidence/03-lifecycle-server-log.txt`.

| Step | Success (201) | No token (401) | Bad body (400) |
|---|---|---|---|
| [1] `RequestIdMiddleware` makes UUID, sets `X-Request-Id` | ✔ | ✔ | ✔ |
| [2] `JwtAuthGuard` verifies token, loads user | ✔ | **✘ throws 401** | ✔ |
| [3] `RolesGuard` checks `@Roles(REQUESTER)` | ✔ | skipped | ✔ |
| [4] `ResponseEnvelopeInterceptor` (global) entry | ✔ | skipped | ✔ |
| [5] `LifecycleTraceInterceptor` (route) entry | ✔ | skipped | ✔ |
| [6] `ValidationPipe` → `CreateRequestDto` | ✔ | skipped | **✘ throws 400** |
| [7] `RequestsController.create` | ✔ | skipped | skipped |
| [8] `RequestsService.create` (transaction) | ✔ | skipped | skipped |
| [9] route interceptor return / `[x]` error path | return | skipped | error path, rethrows |
| [10] global interceptor wraps `{success,data,requestId}` | ✔ | skipped | not wrapped |
| Nest exception layer → standard error JSON | – | ✔ | ✔ |
| [end] middleware `finish` event: method, path, status, ms | ✔ | ✔ | ✔ |

Key points:
- **Guards run before interceptors and pipes.** A 401 from the guard skips all later stages. The interceptors never see that request, which is why the HTTP log is written by the middleware on the response `finish` event. That log also covers 404s for unknown routes.
- **Pipes run inside the interceptor chain**, so a 400 from the pipe reaches the interceptor's error path. The interceptor rethrows it unchanged. Errors are never turned into a success envelope.
- Because guards run before pipes, the guard reads only the `Authorization` header. Ownership is checked later in the service (`RequestAccessPolicy`), after the DTO and `ParseIdPipe` have run.
- The envelope interceptor does not change the status code (201 stays 201) and skips values that are already wrapped.
- Logs contain the method, the path without the query string, the status, the duration and the request ID. They never contain bodies, passwords, tokens or the Authorization header.

## 4. Concurrency strategy and consistency

Every state-changing service method runs inside `store.transaction(work)`:

1. **Serialised execution.** The in-memory store keeps a promise queue (a mutex). Each transaction starts only after the previous one finishes, so "count active jobs → check limit → assign" cannot interleave with another request. Node runs JavaScript on one thread, but `await` points could otherwise let two requests read the same count.
2. **Rollback.** A snapshot (`structuredClone`) is taken at the start. If `work` throws (for example 409 capacity), the snapshot is restored, so a failed action leaves the request, assignment and history unchanged.
3. **Compare-and-set.** `updateRequest(id, patch, expectedStatus)` only writes when the stored status still equals the status the service checked. A stale status change gets 409 instead of overwriting.
4. **Append-only history.** Each successful status change writes one history row (old status, new status, actor, time, note) in the same transaction. The creation event (`null → OPEN`) is written together with the request.

Evidence: `test/cross-cutting.e2e-spec.ts` and `npm run demo:race` (`evidence/04-concurrency-demo.txt`). 8 parallel creations give exactly 5 × 201 and 3 × 409. 5 parallel assignments to one technician give exactly 3 × 200 and 2 × 409. The failed requests stay OPEN with 1 history entry. For PostgreSQL (Assignment 3) the same `transaction()` method maps to a real database transaction with row locks.
