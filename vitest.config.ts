import { defineConfig } from 'vitest/config'
import { classTables } from './vite-plugins/class-tables.ts'

export default defineConfig({
  plugins: [classTables()],
  resolve: {
    tsconfigPaths: true
  },
  test: {
    include: [
      'src/**/*.test.ts',
      'scripts/**/*.test.ts',
      'perf/**/*.test.ts',
      'vite-plugins/**/*.test.ts'
    ],
    env: {
      LOG_LEVEL: 'warn',
      RUNTIME_CACHE_DISABLE_BUILD_CACHE: 'true',
      VITE_SITE_URL: 'https://www.petit-meme.io',
      BUNNY_STREAM_API_ORIGIN: 'https://video.bunnycdn.com',
      BUNNY_STORAGE_API_ORIGIN: 'https://storage.bunnycdn.com',
      VITE_BUNNY_ORIGIN: 'https://cdn-test.petit-meme.io',
      VITE_BUNNY_IMAGES_ORIGIN: 'https://images-test.petit-meme.io'
    },
    setupFiles: ['./vitest.setup.ts'],
    pool: 'threads',
    isolate: false,
    maxWorkers: 2,
    silent: false,
    expect: { requireAssertions: true },
    restoreMocks: true,
    sequence: { shuffle: { files: true, tests: true } }
  }
})
