/**
 * Seed command: `npm run seed`
 * Resets storage and loads the demo accounts, categories and requests, then prints them.
 *
 * With the in-memory store the data lives only inside one process, so the running
 * server seeds itself on startup (SEED_ON_START=true) and this command is a dry run
 * that proves the seed is reproducible. With a database store the data persists.
 */
import 'reflect-metadata';

// Must be set before AppModule is loaded (ConfigModule reads the environment at import time).
process.env.SEED_ON_START = 'false';
process.env.LIFECYCLE_TRACE = 'false';

const { NestFactory } = await import('@nestjs/core');
const { AppModule } = await import('./app.module.js');
const { SeedService } = await import('./seed/seed.service.js');

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error', 'warn', 'log'],
});
try {
  const summary = await app.get(SeedService).run();
  console.log('\nFixFlow seed complete');
  console.log(`Storage driver : ${summary.driver}`);
  console.log(`Categories     : ${summary.categories}`);
  console.log(`Requests       : ${summary.requests}`);
  console.log(`Password (all) : ${summary.password}`);
  console.table(summary.users);
} finally {
  await app.close();
}
