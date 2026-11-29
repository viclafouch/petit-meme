import { defineConfig, devices } from '@playwright/test'
// oxlint-disable-next-line import/no-unassigned-import -- the network guard installs itself on import, in the runner and in every worker that loads this config
import './e2e/network-guard'
import { OUTSIDE_SERVICES_READY } from './e2e/emulators/emulator'
import { E2E_BASE_URL, IS_CI } from './e2e/env'

const START_OUTSIDE_SERVICES =
  'pnpm exec vite-node --config e2e/emulators/vite.config.ts e2e/emulators/index.ts'

const APP_READINESS_URL = new URL('/health', E2E_BASE_URL).href

const SERVER_LOG_DIRECTORY = 'e2e/.logs'
const START_SERVER = `mkdir -p ${SERVER_LOG_DIRECTORY} && pnpm run start:e2e > ${SERVER_LOG_DIRECTORY}/server.log 2>&1`

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  timeout: 30_000,
  globalTimeout: 900_000,
  forbidOnly: IS_CI,
  workers: 3,
  reporter: IS_CI
    ? [['list'], ['html', { open: 'never' }], ['github']]
    : [['list']],
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    reducedMotion: 'reduce',
    serviceWorkers: 'block'
  },
  webServer: [
    {
      name: 'Outside services',
      command: START_OUTSIDE_SERVICES,
      wait: { stdout: new RegExp(OUTSIDE_SERVICES_READY, 'u') },
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 }
    },
    {
      name: 'App',
      command: IS_CI ? START_SERVER : `pnpm run build:e2e && ${START_SERVER}`,
      url: APP_READINESS_URL,
      timeout: 300_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 }
    }
  ],
  projects: [
    {
      name: 'seed',
      testMatch: /seed\.setup\.ts/u
    },
    {
      name: 'auth',
      testMatch: /auth\.setup\.ts/u,
      dependencies: ['seed']
    },
    {
      name: 'chromium',
      testMatch: /.*\.spec\.ts/u,
      testIgnore: [/.*\.mobile\.spec\.ts/u, /.*\.last\.spec\.ts/u],
      use: { ...devices['Desktop Chrome'], locale: 'fr-FR' },
      dependencies: ['auth']
    },
    {
      name: 'mobile-safari',
      testMatch: /.*\.mobile\.spec\.ts/u,
      use: { ...devices['iPhone 15'], locale: 'fr-FR' },
      dependencies: ['auth']
    },
    {
      name: 'mobile-chrome',
      testMatch: /(?:meme-files|phone-journey)\.mobile\.spec\.ts/u,
      use: { ...devices['Pixel 7'], locale: 'fr-FR' },
      dependencies: ['auth']
    },
    {
      name: 'last',
      testMatch: /.*\.last\.spec\.ts/u,
      use: { ...devices['Desktop Chrome'], locale: 'fr-FR' },
      dependencies: ['chromium', 'mobile-safari', 'mobile-chrome']
    }
  ]
})
