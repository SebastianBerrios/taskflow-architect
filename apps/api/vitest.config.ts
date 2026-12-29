import { defineConfig } from 'vitest/config';

// Unit and HTTP tests: no database, no broker.
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    exclude: ['test/integration/**'],
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/main.ts', 'src/migrate.ts'],
    },
  },
});
