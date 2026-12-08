import { defineConfig } from '@playwright/test';

/**
 * End-to-end checks against a running site. Start one first (npm run build && npm start,
 * or a deployed preview), then: E2E_BASE_URL=https://… npm run test:e2e
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  use: { baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' },
});
