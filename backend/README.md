# FSWD Lab 10 (Updated) — VOID IZ VACCUM Backend API

Author: **Faizan** (`241941@students.au.edu.pk`)

Updated modular NestJS backend for the Void Iz Vaccum storefront, featuring the **complete Nest request pipeline**: middleware, guards, interceptors, pipes and exception filters, around the controllers, modules and services. Data is stored in **PostgreSQL** (via `pg`, node-postgres).

## Request pipeline

```
Request
  │
  ├─ 1. Middleware   RequestContextMiddleware     X-Request-Id, security headers, access log
  ├─ 2. Guards       RateLimitGuard               300 reads / 30 writes per min per IP  → 429
  │                  ApiKeyGuard                  @AdminOnly() routes need x-api-key    → 401
  ├─ 3. Interceptor  ResponseEnvelopeInterceptor  (before) notes handler, 5 s timeout   → 408
  ├─ 4. Pipes        ParseIdPipe                  ":id" → positive integer              → 400
  │                  SchemaValidationPipe         validate, trim, coerce, whitelist     → 400
  ├─ 5. Controller   *Controller
  ├─ 6. Service      *Service                     pricing, stock, filtering             → 404 / 409
  ├─ 7. Interceptor  ResponseEnvelopeInterceptor  (after) { success, data, meta }
  └─ 8. Filter       AllExceptionsFilter          any error → { success:false, error, meta }
```

Every response carries `meta.pipeline`, the list of stages that request really passed through, with timings (handy in Postman).

Run `npm run test:pipeline` to boot the app and check every branch: success, pipe 400s, guard 401/429, service 404/409, filter shape, server-side pricing (16 checks, see `test/pipeline.e2e.ts`).

| Piece | File |
|---|---|
| Request context (AsyncLocalStorage trace) | `src/common/request-context.ts` |
| Middleware | `src/common/middleware/request-context.middleware.ts` |
| Guards | `src/common/guards/rate-limit.guard.ts`, `src/common/guards/api-key.guard.ts` |
| `@AdminOnly()` decorator | `src/common/decorators/admin-only.decorator.ts` |
| Interceptor | `src/common/interceptors/response-envelope.interceptor.ts` |
| Pipes | `src/common/pipes/schema-validation.pipe.ts`, `src/common/pipes/parse-id.pipe.ts` |
| Filter | `src/common/filters/all-exceptions.filter.ts` |
| Schemas (DTOs) | `src/products/products.schemas.ts`, `src/orders/orders.schemas.ts`, inline in reviews/newsletter controllers |
| Registration | `src/app.module.ts` (`configure()` for middleware; `APP_GUARD`, `APP_INTERCEPTOR`, `APP_FILTER`) |

## Store logic

- **Server-side pricing.** `POST /orders` only accepts `productId` + `quantity`. Prices come from `ProductsService`; any `price` or `total` a client sends is stripped by the pipe.
- **Stock.** Every cart line is checked before any stock is taken. Asking for more than is left returns `409`.
- **Shipping & promos.** `standard` $5 (free from $100), `express` $12, `pickup` free. Codes: `BLUETEAM10` (10%), `STUDENT15` (15%).
- **Ethics.** An order needs `ethicsAccepted: true` (gear only for systems you own or are authorised to test).
- **Privacy.** Order lists and subscriber lists are staff-only. Shoppers track an order with order number **and** email. Subscribing gives the same reply whether or not the email is already on the list.

## Database

PostgreSQL, accessed with plain parameterised SQL through one connection pool (`src/database/database.service.ts`, global `DatabaseModule`).

| Table | Holds |
|---|---|
| `products` | catalog and stock |
| `orders` / `order_items` | placed orders and their lines (prices copied at checkout time) |
| `reviews` | reviews, optionally linked to a product |
| `newsletter_subscribers` | emails (`UNIQUE`) |

- On startup the API creates any missing tables (`src/database/schema.ts`) and, if `products` is empty, inserts the starting data (`src/database/seed.ts`).
- Checkout runs in one transaction: product rows are locked (`SELECT … FOR UPDATE`), stock is checked and taken, then the order and its items are inserted. Any failure rolls all of it back.
- `GET /health` also pings the database and returns `503` if it is unreachable.

### First-time setup

```bash
cp .env.example .env     # then set PGPASSWORD (skip if .env already exists)
npm run db:setup         # sudo: creates role + databases void_store and void_store_test
```

Connection settings are read from `.env` (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, or a single `DATABASE_URL`). `.env` is git-ignored.

- `npm run db:reset` drops the store tables; the next start recreates and reseeds them.
- `npm run test:pipeline` uses the separate `void_store_test` database and wipes it on every run, so tests never touch your real data. A wipe is refused on any database whose name doesn't end in `_test`.

## Running

```bash
npm install
npm run start:dev            # http://localhost:3000
PORT=3100 npm run start:dev  # if 3000 is taken
```

- Storefront: `http://localhost:3000/store` (served by Nest), or open `../Lab10_Updated_Void_iz_VAccum_Store.html` directly, which calls `http://localhost:3000`. To point it elsewhere, open it once with `?api=http://localhost:3100`.
- Staff key: header `x-api-key: void-lab-admin` (change it with the `ADMIN_API_KEY` env var).

## Endpoints

| Method | Endpoint | Access | Notes |
|---|---|---|---|
| GET | `/` | public | API overview |
| GET | `/health` | public | liveness |
| GET | `/pipeline` | public | pipeline stages described |
| GET | `/products` | public | `?search=&category=&tag=&minPrice=&maxPrice=&inStock=true&sort=price-asc\|price-desc\|rating\|name` |
| GET | `/products/:id` | public | |
| POST | `/products` | staff | `{ name, category, description, price, tag?, imageUrl?, stock?, highlights?, useCase? }` |
| POST | `/orders` | public | `{ firstName, lastName, email, address, city, shipping?, promoCode?, items:[{productId, quantity}], ethicsAccepted:true }` |
| GET | `/orders/track/:orderNumber?email=` | public | your own order only |
| GET | `/orders` | staff | `?email=&status=` |
| GET | `/orders/:id` | staff | |
| GET | `/reviews` | public | `?rating=&productId=&search=` |
| POST | `/reviews` | public | `{ rating 1-5, comment, author, tag?, productId? }` |
| POST | `/newsletter/subscribe` | public | `{ email }` |
| GET | `/newsletter` | staff | `?search=` |

### Response shape

```json
{ "success": true,  "data": { ... }, "meta": { "requestId": "...", "statusCode": 200, "durationMs": 1.2, "pipeline": [ ... ] } }
{ "success": false, "error": { "statusCode": 400, "message": "Invalid order", "details": [{ "field": "email", "message": "must be a valid email address" }] }, "meta": { ... } }
```

## Postman

Import `postman_collection.json`. It sets `baseUrl` and `apiKey` as collection variables and includes a request for each pipeline branch: success, pipe rejection, guard rejection, 404 and stock conflict.
