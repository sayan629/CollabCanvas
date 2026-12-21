import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './integration',
  globalTeardown: './integration/teardown.ts',
  timeout: 240000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5175', channel: 'msedge' },
  webServer: [
    { command: 'npm run dev -- --host 127.0.0.1 --port 5175 --strictPort --bypass-lock',
      env: { VITE_LEGACY_FIXTURES: '0', VITE_GOOGLE_CLIENT_ID: '', VITE_DEV_API_TARGET: 'http://127.0.0.1:5011' },
      url: 'http://127.0.0.1:5175', reuseExistingServer: false },
    { command: 'npx tsx tests/e2e-server.ts', cwd: '../server',
      env: { NODE_ENV: 'test', PORT: '5011', CLIENT_ORIGIN: 'http://127.0.0.1:5175', COLLABCANVAS_MEASURE: '1',
        COLLABCANVAS_BENCHMARK: process.env.COLLABCANVAS_BENCHMARK ?? '0' },
      url: 'http://127.0.0.1:5011/api/health', timeout: 90000, reuseExistingServer: false, stdout: 'pipe',
      gracefulShutdown: { signal: 'SIGTERM', timeout: 15000 } },
  ],
})
