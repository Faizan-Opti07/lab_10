import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getInfo() {
    return {
      name: 'VOID IN VACCUM STORE API',
      lab: 'FSWD Lab 10 (Updated)',
      author: 'Faizan',
      version: '2.1.0',
      description: 'Updated Lab 10 REST API for Void in Vaccum Store - ethical cyber security learning gear by Faizan',
      storefront: '/store',
      modules: ['products', 'orders', 'reviews', 'newsletter'],
      auth: 'Routes marked [staff] need header x-api-key',
      endpoints: {
        app: {
          'GET /': 'This overview',
          'GET /health': 'Liveness check',
          'GET /pipeline': 'The request pipeline stages this API runs',
        },
        products: {
          'GET /products': 'List products (?search=&category=&tag=&minPrice=&maxPrice=&inStock=&sort=)',
          'GET /products/:id': 'Get one product',
          'POST /products': '[staff] Create a product',
        },
        orders: {
          'POST /orders': 'Place an order (prices and stock are checked on the server)',
          'GET /orders/track/:orderNumber?email=': 'Track your own order',
          'GET /orders': '[staff] List orders',
          'GET /orders/:id': '[staff] Get one order',
        },
        reviews: {
          'GET /reviews': 'List reviews (?rating=&productId=&search=)',
          'POST /reviews': 'Submit a review',
        },
        newsletter: {
          'POST /newsletter/subscribe': 'Subscribe',
          'GET /newsletter': '[staff] List subscribers',
        },
      },
    };
  }

  getPipeline() {
    return [
      { order: 1, stage: 'middleware', name: 'RequestContextMiddleware', does: 'Assigns X-Request-Id, sets security headers, logs the request' },
      { order: 2, stage: 'guard', name: 'RateLimitGuard', does: '300 reads / 30 writes per minute per IP, else 429' },
      { order: 3, stage: 'guard', name: 'ApiKeyGuard', does: 'Routes marked @AdminOnly() need x-api-key, else 401' },
      { order: 4, stage: 'interceptor', name: 'ResponseEnvelopeInterceptor (before)', does: 'Notes the handler, starts a 5s timeout' },
      { order: 5, stage: 'pipe', name: 'ParseIdPipe / SchemaValidationPipe', does: 'Coerces, trims, whitelists and validates params, query and body, else 400' },
      { order: 6, stage: 'controller', name: '*Controller', does: 'Maps the route to a service call' },
      { order: 7, stage: 'service', name: '*Service', does: 'Business logic: pricing, stock, filtering' },
      { order: 8, stage: 'interceptor', name: 'ResponseEnvelopeInterceptor (after)', does: 'Wraps data in { success, data, meta }, sets X-Response-Time' },
      { order: 9, stage: 'filter', name: 'AllExceptionsFilter', does: 'Turns any thrown error into { success:false, error, meta }' },
    ];
  }
}
