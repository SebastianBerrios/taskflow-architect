import { sql, type Kysely } from 'kysely';
import { Migrator, type Migration } from 'kysely/migration';

const initialSchema: Migration = {
  async up(db: Kysely<unknown>): Promise<void> {
    await sql`
      CREATE TABLE users (
        id            uuid PRIMARY KEY,
        email         text NOT NULL UNIQUE,
        password_hash text NOT NULL,
        created_at    timestamptz NOT NULL
      )`.execute(db);

    await sql`
      CREATE TABLE tasks (
        id           uuid PRIMARY KEY,
        owner_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
        description  text,
        status       text NOT NULL CHECK (status IN ('pending', 'in_progress', 'completed')),
        version      integer NOT NULL,
        created_at   timestamptz NOT NULL,
        updated_at   timestamptz NOT NULL,
        completed_at timestamptz
      )`.execute(db);

    await sql`CREATE INDEX tasks_owner_created ON tasks (owner_id, created_at DESC, id DESC)`.execute(
      db,
    );

    await sql`
      CREATE TABLE outbox (
        id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        seq          bigint GENERATED ALWAYS AS IDENTITY,
        event_type   text NOT NULL,
        payload      jsonb NOT NULL,
        occurred_at  timestamptz NOT NULL,
        published_at timestamptz
      )`.execute(db);

    // Partial index: the relay only ever looks at what is still pending.
    await sql`CREATE INDEX outbox_pending ON outbox (seq) WHERE published_at IS NULL`.execute(
      db,
    );
  },
};

export async function migrateToLatest<T>(db: Kysely<T>): Promise<string[]> {
  const migrator = new Migrator({
    db,
    provider: {
      getMigrations: () => Promise.resolve({ '001_initial_schema': initialSchema }),
    },
  });
  const { error, results = [] } = await migrator.migrateToLatest();
  if (error) {
    throw error instanceof Error ? error : new Error('Migration failed', { cause: error });
  }
  return results.map((result) => result.migrationName);
}
