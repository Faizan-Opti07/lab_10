import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ApiKeyGuard } from './common/guards/api-key.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { DatabaseModule } from './database/database.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { OrdersModule } from './orders/orders.module';
import { ProductsModule } from './products/products.module';
import { ReviewsModule } from './reviews/reviews.module';

/**
 * Request pipeline, in the order Nest runs it:
 *   1. Middleware    RequestContextMiddleware   (id, headers, access log)
 *   2. Guards        RateLimitGuard -> ApiKeyGuard
 *   3. Interceptor   ResponseEnvelopeInterceptor (before)
 *   4. Pipes         ParseIdPipe / SchemaValidationPipe (per route)
 *   5. Controller -> Service
 *   6. Interceptor   ResponseEnvelopeInterceptor (after: wraps the response)
 *   7. Filter        AllExceptionsFilter (only when something throws)
 * Guards, interceptor and filter are registered here (not in main.ts) so they
 * get dependency injection, e.g. Reflector in ApiKeyGuard.
 */
@Module({
  imports: [DatabaseModule, ProductsModule, OrdersModule, ReviewsModule, NewsletterModule],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: ApiKeyGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
