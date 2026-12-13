import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';
import type { AppConfig } from './config/env.validation.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  const port = app
    .get(ConfigService<AppConfig, true>)
    .get('PORT', { infer: true });
  await app.listen(port);
  new Logger('Bootstrap').log(
    `FixFlow API running at http://localhost:${port}/api`,
  );
}

await bootstrap();
