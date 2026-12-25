import { defineConfig } from 'vitest/config'

const DATABASE_TESTS = 'src/**/*.db.test.ts'
const TESTS_REPLACING_GLOBALS = 'scripts/oxlint/**/*.test.ts'

export default defineConfig({
  resolve: {
    tsconfigPaths: true
  },
  test: {
    env: {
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
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: [
            'src/**/*.test.ts',
            'scripts/**/*.test.ts',
            'perf/**/*.test.ts',
            'vite-plugins/**/*.test.ts'
          ],
          exclude: [DATABASE_TESTS, TESTS_REPLACING_GLOBALS]
        }
      },
      {
        extends: true,
        test: {
          name: 'lint-rules',
          include: [TESTS_REPLACING_GLOBALS],
          isolate: true
        }
      },
      {
        extends: true,
        test: {
          name: 'database',
          include: [DATABASE_TESTS],
          globalSetup: ['./vitest.database.ts'],
          setupFiles: ['./vitest.database-setup.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 1 }
        }
      }
    ]
  }
})
