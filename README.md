# FSWD Lab 10 (Updated) — VOID IN VACCUM Store & NestJS Request Pipeline

**Author:** Faizan (`241941@students.au.edu.pk`)  
**Repository:** `Faizan-Opti07/lab_10`

Updated full-stack e-commerce storefront and modular NestJS backend featuring the **complete NestJS request pipeline** (`Middleware → Guards → Interceptor (before) → Pipes → Controller → Service → Interceptor (after) / Exception Filter`) and a live **NestJS Request Pipeline Inspector** built into the storefront.

## Updated Lab 10 Components

- **Storefront UI (`Lab10_Updated_Void_iz_VAccum_Store.html`)**
  - **Updated Catalog (`CYBER GEAR (UPDATED)`)**: Search, category filter pills, sorting (`featured`, `price-asc`, `price-desc`, `rating`, `name`), `IN STOCK` filter, stock badges, rating & review counts, compare-at prices, and an interactive Product Details modal (`GET /products/:id`).
  - **Updated NestJS Pipeline Inspector (`NESTJS PIPELINE (UPDATED)`)**: Visualizes `meta.pipeline`, `X-Request-Id`, `X-Response-Time`, and `X-RateLimit-Remaining` in real time, with 1-click probes for `200`, `400` (Pipes), `401` (ApiKeyGuard), and `404` (Service + AllExceptionsFilter), plus a **Staff Console** (`@AdminOnly()`).
  - **Updated Bag, Checkout & Order Tracker**: Shipping options (`standard` / `express` / `pickup`), promo codes (`BLUETEAM10`, `STUDENT15`), server-side pricing & atomic stock reservation (`POST /orders`), and public order lookup (`GET /orders/track/:orderNumber?email=`).
  - **Updated Reviews & Newsletter**: Rating filters, product-linked reviews (`GET`/`POST /reviews`), and newsletter signup (`POST /newsletter/subscribe`).
- **Backend API (`backend/` — `fswd-lab-10-backend`)**
  - **Middleware**: `RequestContextMiddleware` (`src/common/middleware/request-context.middleware.ts`)
  - **Guards**: `RateLimitGuard`, `ApiKeyGuard`, `@AdminOnly()` (`src/common/guards/`, `src/common/decorators/`)
  - **Interceptor**: `ResponseEnvelopeInterceptor` (`src/common/interceptors/response-envelope.interceptor.ts`)
  - **Pipes**: `ParseIdPipe`, `SchemaValidationPipe` (`src/common/pipes/`)
  - **Exception Filter**: `AllExceptionsFilter` (`src/common/filters/all-exceptions.filter.ts`)
  - **Domain Modules**: `ProductsModule`, `OrdersModule`, `ReviewsModule`, `NewsletterModule`
  - **E2E Pipeline Tests**: `backend/test/pipeline.e2e.ts` (17 checks)
  - **Postman Collection**: `backend/postman_collection.json`

## Running Locally

```bash
cd backend
npm install
npm run test:pipeline
npm run start:dev
```

- **Storefront:** `http://localhost:3000/store`
- **API Overview:** `http://localhost:3000/`
- **Pipeline Spec:** `http://localhost:3000/pipeline`
- **Staff API Key:** `x-api-key: void-lab-admin`
