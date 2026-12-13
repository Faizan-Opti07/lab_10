import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../common/decorators.js';
import type { AuthenticatedUser } from '../common/types.js';
import { ReportsService } from './reports.service.js';

@Controller('dashboard')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** GET /api/dashboard - role-specific summary for any authenticated user. */
  @Get()
  dashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.reports.dashboard(user);
  }
}
