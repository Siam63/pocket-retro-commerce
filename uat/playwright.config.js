import { defineConfig, devices } from '@playwright/test';

const chrome = devices['Pixel 7'];
const iphone = devices['iPhone 14'];
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 2, // A real bug fails three times. A network blip does not.
  workers: 2,
  reporter: [['list'], ['json', { outputFile: 'results.json' }], ['html', { open: 'never' }]],
  use: { baseURL: process.env.UAT_URL || 'https://shoppocketretro.com', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'android-chrome', use: { ...chrome, userAgent: chrome.userAgent + ' PocketRetroUAT' } },
    { name: 'iphone-safari', testMatch: /cart\.spec/, use: { ...iphone, userAgent: iphone.userAgent + ' PocketRetroUAT' } },
  ],
});
