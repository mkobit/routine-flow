import 'temporal-polyfill/global'
import { defineConfig } from '@playwright/test'
import * as path from 'node:path'

export default defineConfig({
  testDir: '.',
  testMatch: 'walkthrough.manual.ts',
  globalSetup: './walkthrough-global-setup.ts',
  outputDir: path.join(
    process.env.WALKTHROUGH_OUT_DIR ?? path.resolve(import.meta.dirname, '../.scratch/walkthrough'),
    '.playwright',
  ),
  timeout: 180_000,
  workers: 1,
  reporter: [['list']],
  use: {
    screenshot: 'off',
    video: 'off',
    trace: 'off',
  },
})
