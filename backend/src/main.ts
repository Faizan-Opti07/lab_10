import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { join } from 'path';
import { AppModule } from './app.module';

const STOREFRONT = join(__dirname, '..', '..', 'Lab10_Updated_Void_iz_VAccum_Store.html');

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  app.useBodyParser('json', { limit: '20kb' });

  // The storefront can be opened from file:// or served at /store below.
  app.enableCors({
    origin: true,
    allowedHeaders: ['Content-Type', 'x-api-key', 'x-request-id'],
    exposedHeaders: [
      'X-Request-Id',
      'X-Response-Time',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'Retry-After',
    ],
  });

  // Plain static page, served outside the API pipeline.
  app.getHttpAdapter().get('/store', (_req: Request, res: Response) => res.sendFile(STOREFRONT));
  app.useStaticAssets(join(__dirname, '..', '..', 'assets'), { prefix: '/assets/', maxAge: '7d' });

  app.enableShutdownHooks();
  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 Void Iz Vaccum API (Updated Lab 10 · Faizan): http://localhost:${port}`);
  console.log(`🛒 Storefront:                                      http://localhost:${port}/store`);
}
bootstrap();
