// @ts-check
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  
  /* Generates the HTML report */
  reporter: [['html', { open: 'never' }]],

  use: {
    baseURL: 'http://sqe-wordpress.local',

    /* Attach screenshot, video, and trace to the HTML report */
    screenshot: 'on',
    video: 'on',
    trace: 'on-first-retry',
  },

  /* Browsers specified in your SQE Proposal (Chrome, Firefox, Edge) */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'Microsoft Edge',
      use: { ...devices['Desktop Edge'], channel: 'msedge' },
    },
  ],
});