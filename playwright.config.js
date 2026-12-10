// @ts-check
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 60000, // Give local WordPress up to 60s per test
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 1, // Automatically retry once if a local PHP worker hiccups
  workers: 2, // Prevents overloading LocalWP's local PHP server
  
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