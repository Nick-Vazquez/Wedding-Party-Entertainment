import { defineConfig, devices } from '@playwright/test'
import dotenv from 'dotenv'

// The test runner process (unlike `next dev`/`next build`, which load env
// files on their own) never gets .env.local unless something loads it here —
// VS Code's Playwright extension spawns this process directly, bypassing
// whatever a login shell's profile would otherwise export.
dotenv.config({ path: '.env.local' })

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
