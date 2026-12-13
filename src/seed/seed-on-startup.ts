import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/env.validation.js';
import { SeedService } from './seed.service.js';

/** Loads demo data when the app starts if SEED_ON_START=true (default for in-memory storage). */
@Injectable()
export class SeedOnStartup implements OnApplicationBootstrap {
  constructor(
    private readonly seed: SeedService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('SEED_ON_START', { infer: true })) {
      await this.seed.run();
    }
  }
}
