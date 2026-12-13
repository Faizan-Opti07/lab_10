VOID IN VACCUM STORE — FSWD Lab 10 (Updated) by Faizan

Files:
- Lab10_Updated_Void_iz_VAccum_Store.html: Updated responsive ecommerce storefront wired to the NestJS API (catalog filters/sorting, stock badges, product detail modal, updated bag, checkout with shipping & promo codes, order tracking, reviews, newsletter, live NestJS Request Pipeline Inspector, and Staff Console).
- assets/products/: Local product images served statically at /assets/ when running via NestJS (and relatively when opened directly).
- backend/: Modular NestJS REST API (`fswd-lab-10-backend`) with the complete request pipeline:
  1. Middleware: RequestContextMiddleware (X-Request-Id, security headers, AsyncLocalStorage trace, access log)
  2. Guards: RateLimitGuard (300 reads / 30 writes per min), ApiKeyGuard (@AdminOnly() x-api-key)
  3. Interceptor: ResponseEnvelopeInterceptor (5s timeout, { success, data, meta } envelope, X-Response-Time)
  4. Pipes: ParseIdPipe, SchemaValidationPipe (coercion, trimming, whitelisting, validation)
  5. Controllers & Services: App, Products, Orders, Reviews, Newsletter (PostgreSQL)
  6. Exception Filter: AllExceptionsFilter (unified JSON error envelope with meta.pipeline)

How to run:
1. cd backend
2. npm install
3. npm run test:pipeline   # verifies all 17 NestJS request pipeline checks
4. npm run start:dev       # starts API at http://localhost:3000
5. Open http://localhost:3000/store in your browser.
