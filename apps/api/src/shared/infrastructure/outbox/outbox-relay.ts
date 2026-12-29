import type { Kysely, Selectable } from 'kysely';
import type { Database, OutboxTable } from '../database/database.js';
import {
  EVENT_SCHEMA_VERSION,
  type EventMessage,
  type EventPublisher,
} from '../messaging/event-message.js';

export function toEventMessage(row: Selectable<OutboxTable>): EventMessage {
  return {
    eventId: row.id,
    type: row.event_type,
    schemaVersion: EVENT_SCHEMA_VERSION,
    occurredAt: row.occurred_at.toISOString(),
    data: row.payload,
  };
}

/**
 * Moves pending events from the outbox to the broker. Delivery is at least
 * once: a crash between publishing and committing sends an event again, which
 * is why the consumer deduplicates by `eventId`.
 */
export class OutboxRelay {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly publisher: EventPublisher,
    private readonly batchSize: number,
  ) {}

  /** @returns how many events were published, and the error that stopped it. */
  flush(): Promise<{ published: number; error?: unknown }> {
    return this.db.transaction().execute(async (trx) => {
      const rows = await trx
        .selectFrom('outbox')
        .selectAll()
        .where('published_at', 'is', null)
        .orderBy('seq')
        .limit(this.batchSize)
        // Several API instances can run this at once without taking the same rows.
        .forUpdate()
        .skipLocked()
        .execute();

      let published = 0;
      for (const row of rows) {
        try {
          await this.publisher.publish(toEventMessage(row));
        } catch (error) {
          // Keep what was already sent marked; the rest waits for the next run.
          return { published, error };
        }
        await trx
          .updateTable('outbox')
          .set({ published_at: new Date() })
          .where('id', '=', row.id)
          .execute();
        published++;
      }
      return { published };
    });
  }
}
