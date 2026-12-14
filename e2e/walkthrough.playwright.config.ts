import 'temporal-polyfill/global'
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'walkthrough.manual.ts',
  globalSetup: './walkthrough-global-setup.ts',
  timeout: 180_000,
  workers: 1,
  reporter: [['list']],
  use: {
    screenshot: 'off',
    video: 'off',
    trace: 'off',
  },
})
