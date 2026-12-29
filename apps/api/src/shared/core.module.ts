import { randomUUID } from 'node:crypto';
import { Global, Module, type DynamicModule, type OnApplicationShutdown } from '@nestjs/common';
import type { Kysely } from 'kysely';
import type { Clock, IdGenerator } from './application/ports.js';
import type { AppConfig } from './infrastructure/config.js';
import { createDatabase, type Database } from './infrastructure/database/database.js';
import { APP_CONFIG, CLOCK, DATABASE, ID_GENERATOR } from './tokens.js';

class DatabaseShutdown implements OnApplicationShutdown {
  constructor(private readonly db: Kysely<Database>) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.destroy();
  }
}

const systemClock: Clock = { now: () => new Date() };
const uuidGenerator: IdGenerator = { next: () => randomUUID() };

/** Cross-cutting dependencies, available to every feature module. */
@Global()
@Module({})
export class CoreModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: CoreModule,
      providers: [
        { provide: APP_CONFIG, useValue: config },
        { provide: DATABASE, useFactory: () => createDatabase(config.db) },
        { provide: CLOCK, useValue: systemClock },
        { provide: ID_GENERATOR, useValue: uuidGenerator },
        {
          provide: DatabaseShutdown,
          useFactory: (db: Kysely<Database>) => new DatabaseShutdown(db),
          inject: [DATABASE],
        },
      ],
      exports: [APP_CONFIG, DATABASE, CLOCK, ID_GENERATOR],
    };
  }
}
