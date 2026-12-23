import { defineConfig, devices } from '@playwright/test'

const appSecret = 'e2e-app-secret-0123456789abcdef0123456789'
const chromiumExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const externalBaseURL = process.env.E2E_BASE_URL

export default defineConfig({
  testDir: './tests',
  testMatch: ['api/**/*.spec.ts', 'e2e/**/*.spec.ts'],
  fullyParallel: false,
  workers: externalBaseURL ? 1 : 2,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: externalBaseURL || 'http://localhost:3100',
    locale: 'en-US',
    trace: 'on-first-retry',
    ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {}),
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['e2e/mobile.spec.ts'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile',
      testMatch: ['e2e/mobile.spec.ts'],
      use: { ...devices['Pixel 5'] },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : [
        {
          command: 'mkdir -p test-results && rm -f test-results/e2e.db && bun server/database/migrate.ts && bun .output/server/index.mjs',
          url: 'http://localhost:3100',
          reuseExistingServer: false,
          timeout: 120_000,
          env: {
            ...process.env,
            PORT: '3100',
            SQLITE_DB_PATH: 'test-results/e2e.db',
            NUXT_ADMIN_PASSWORD: 'e2e-admin-password',
            NUXT_APP_SECRET: appSecret,
            NUXT_TRUST_PROXY_HOPS: '1',
            NITRO_PORT: '3100',
          },
        },
        {
          command: 'mkdir -p test-results && rm -f test-results/e2e-noadmin.db && bun server/database/migrate.ts && bun .output/server/index.mjs',
          url: 'http://localhost:3101',
          reuseExistingServer: false,
          timeout: 120_000,
          env: {
            ...process.env,
            PORT: '3101',
            SQLITE_DB_PATH: 'test-results/e2e-noadmin.db',
            NUXT_ADMIN_PASSWORD: '',
            NUXT_APP_SECRET: appSecret,
            NITRO_PORT: '3101',
          },
        },
        {
          command: 'mkdir -p test-results && rm -f test-results/e2e-lockout.db && bun server/database/migrate.ts && bun .output/server/index.mjs',
          url: 'http://localhost:3102',
          reuseExistingServer: false,
          timeout: 120_000,
          env: {
            ...process.env,
            PORT: '3102',
            SQLITE_DB_PATH: 'test-results/e2e-lockout.db',
            NUXT_ADMIN_PASSWORD: 'e2e-admin-password',
            NUXT_APP_SECRET: appSecret,
            NUXT_TRUST_PROXY_HOPS: '0',
            NITRO_PORT: '3102',
          },
        },
      ],
})
