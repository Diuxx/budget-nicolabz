import { defineConfig } from '@playwright/test';
const baseURL = 'http://127.0.0.1:4180';
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 25000,
  expect: { timeout: 4500 },
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'node scripts/preview.mjs', url: baseURL },
});
