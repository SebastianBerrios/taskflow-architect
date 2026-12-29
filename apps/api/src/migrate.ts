// One-off step that runs before the API starts (compose service / ECS task).
import { loadDatabaseConfig } from './shared/infrastructure/config.js';
import { createDatabase } from './shared/infrastructure/database/database.js';
import { migrateToLatest } from './shared/infrastructure/database/migrations.js';

const db = createDatabase(loadDatabaseConfig());
try {
  const applied = await migrateToLatest(db);
  console.log(applied.length ? `applied: ${applied.join(', ')}` : 'schema up to date');
} finally {
  await db.destroy();
}
