import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: { baseURL: 'http://127.0.0.1:5174', channel: 'msedge' },
  webServer: {
    command: 'npm run dev -- --mode test --host 127.0.0.1 --port 5174 --strictPort --bypass-lock',
    env: { VITE_LEGACY_FIXTURES: '1', VITE_GOOGLE_CLIENT_ID: process.env.TEST_GOOGLE_UI === '1' ? 'test-client.apps.googleusercontent.com' : '' },
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
  },
})
