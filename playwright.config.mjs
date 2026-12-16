import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.mjs',
  projects: ['chromium', 'firefox', 'webkit'].map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
  use: { baseURL: 'http://127.0.0.1:5187' },
  workers: 3,
  webServer: [
    {
      command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5187 --strictPort',
      env: { VITE_NEON_AUTH_URL: 'http://127.0.0.1:5187/test-auth' },
      url: 'http://127.0.0.1:5187',
    },
    {
      command:
        'node node_modules/vite/bin/vite.js build && node scripts/offline.mjs && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5188 --strictPort',
      url: 'http://127.0.0.1:5188',
    },
  ],
})
