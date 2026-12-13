import {
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Roles } from '../common/decorators.js';
import { Role } from '../common/enums.js';
import type { AppConfig } from '../config/env.validation.js';
import { SeedService } from './seed.service.js';

/**
 * POST /api/admin/reset - dispatcher only, and only when ENABLE_RESET_ENDPOINT=true.
 * Restores the seeded demo data so the Postman run starts from a known state.
 * It creates no accounts beyond the fixed seed list.
 */
@Controller('admin')
export class SeedController {
  constructor(
    private readonly seed: SeedService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Post('reset')
  @Roles(Role.DISPATCHER)
  @HttpCode(HttpStatus.OK)
  reset() {
    if (!this.config.get('ENABLE_RESET_ENDPOINT', { infer: true })) {
      throw new NotFoundException('Cannot POST /api/admin/reset');
    }
    return this.seed.run();
  }
}
