import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [StorageModule],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
