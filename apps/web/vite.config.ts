import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Never inline fonts as data: URIs, which the Content-Security-Policy blocks.
  build: { assetsInlineLimit: 0 },
  server: {
    // `npm run dev` against a running stack; in Docker, Nginx does this.
    proxy: { '/api': 'http://localhost:8080' },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
