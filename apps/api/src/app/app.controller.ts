import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { getDb, sql } from '@org/database';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getData() {
    return this.appService.getData();
  }

  @Get('health/live')
  getLiveness() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  @Get('health')
  async getHealth() {
    try {
      const db = getDb();
      await db.execute(sql`select 1`);
      return {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
      };
    } catch {
      throw new ServiceUnavailableException('Database connectivity check failed');
    }
  }
}
