import type { Kysely } from 'kysely';
import type { Database } from '../../shared/infrastructure/database/database.js';
import type {
  EventOutbox,
  TaskTransaction,
  TaskUnitOfWork,
} from '../application/ports/task.unit-of-work.js';
import type { TaskEvent } from '../domain/task-events.js';
import { KyselyTaskRepository } from './kysely-task.repository.js';

class KyselyEventOutbox implements EventOutbox {
  constructor(private readonly db: Kysely<Database>) {}

  async append(events: readonly TaskEvent[]): Promise<void> {
    if (events.length === 0) return;
    await this.db
      .insertInto('outbox')
      .values(
        events.map((event) => ({
          event_type: event.type,
          payload: JSON.stringify(event.data),
          occurred_at: event.occurredAt,
          published_at: null,
        })),
      )
      .execute();
  }
}

export class KyselyTaskUnitOfWork implements TaskUnitOfWork {
  constructor(private readonly db: Kysely<Database>) {}

  run<T>(work: (transaction: TaskTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction().execute((trx) =>
      work({
        tasks: new KyselyTaskRepository(trx),
        outbox: new KyselyEventOutbox(trx),
      }),
    );
  }
}
