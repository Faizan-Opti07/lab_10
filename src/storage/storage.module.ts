import { Module } from '@nestjs/common';
import { FIXFLOW_STORE } from './fixflow-store.contract.js';
import { InMemoryFixflowStore } from './in-memory-fixflow.store.js';

/**
 * Binds the FIXFLOW_STORE token to a concrete storage implementation and exports it.
 * Swapping storage (fake store in tests, PostgreSQL in Assignment 3) only changes this binding.
 */
@Module({
  providers: [{ provide: FIXFLOW_STORE, useClass: InMemoryFixflowStore }],
  exports: [FIXFLOW_STORE],
})
export class StorageModule {}
