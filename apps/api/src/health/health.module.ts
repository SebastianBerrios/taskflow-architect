import { Controller, Get, Inject, Module } from '@nestjs/common';
import { sql, type Kysely } from 'kysely';
import { ServiceUnavailableError } from '../shared/domain/errors.js';
import type { Database } from '../shared/infrastructure/database/database.js';
import { DATABASE } from '../shared/tokens.js';

@Controller('health')
class HealthController {
  constructor(@Inject(DATABASE) private readonly db: Kysely<Database>) {}

  /** The process is up: used to decide whether to restart it. */
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  /**
   * It can serve requests: used to decide whether to send it traffic. The
   * broker is left out on purpose, because tasks keep working without it.
   */
  @Get('ready')
  async ready() {
    try {
      await sql`SELECT 1`.execute(this.db);
    } catch {
      throw new ServiceUnavailableError('Database is not reachable');
    }
    return { status: 'ok' };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
