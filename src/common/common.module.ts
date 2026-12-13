import { Module } from '@nestjs/common';
import { LifecycleTracer } from './lifecycle-tracer.js';

/** Shared cross-cutting providers. */
@Module({
  providers: [LifecycleTracer],
  exports: [LifecycleTracer],
})
export class CommonModule {}
