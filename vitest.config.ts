import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 60000,
    env: { DISABLE_RATE_LIMIT: 'true', SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' },
  },
});
