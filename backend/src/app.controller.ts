import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { trace } from './common/request-context';
import { DatabaseService } from './database/database.service';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly db: DatabaseService,
  ) {}

  @Get()
  getInfo() {
    trace('controller', 'AppController.getInfo');
    return this.appService.getInfo();
  }

  @Get('health')
  async health() {
    trace('controller', 'AppController.health');
    if (!(await this.db.ping())) throw new ServiceUnavailableException('Database is unreachable');
    return { status: 'ok', database: 'up', uptimeSeconds: Math.round(process.uptime()) };
  }

  @Get('pipeline')
  pipeline() {
    trace('controller', 'AppController.pipeline');
    return this.appService.getPipeline();
  }
}
