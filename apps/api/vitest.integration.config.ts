import { defineConfig } from 'vitest/config';

// Needs a real Postgres and RabbitMQ (see `docker compose --profile test`).
export default defineConfig({
  test: {
    include: ['test/integration/**/*.spec.ts'],
    // Every file shares the same database.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
