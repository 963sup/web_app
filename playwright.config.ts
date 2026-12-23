import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5281'
export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL },
  webServer: { command: 'pnpm dev --host 127.0.0.1 --port 5281 --strictPort', url: baseURL },
})
