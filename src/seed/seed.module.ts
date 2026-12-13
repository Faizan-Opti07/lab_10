import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { RequestsModule } from '../requests/requests.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { UsersModule } from '../users/users.module.js';
import { SeedOnStartup } from './seed-on-startup.js';
import { SeedController } from './seed.controller.js';
import { SeedService } from './seed.service.js';

@Module({
  imports: [StorageModule, UsersModule, CategoriesModule, RequestsModule],
  controllers: [SeedController],
  providers: [SeedService, SeedOnStartup],
  exports: [SeedService],
})
export class SeedModule {}
