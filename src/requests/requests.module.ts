import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { RequestAccessPolicy } from './request-access.policy.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';

@Module({
  imports: [StorageModule, CommonModule],
  controllers: [RequestsController],
  providers: [RequestsService, RequestAccessPolicy],
  exports: [RequestsService],
})
export class RequestsModule {}
