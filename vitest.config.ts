import { once } from 'node:events'
import { createServer } from 'node:net'
import { defineConfig } from 'vitest/config'
import { classTables } from './vite-plugins/class-tables.ts'

const DATABASE_TESTS = 'src/**/*.db.test.ts'

const findFreePort = async () => {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  server.close()
  await once(server, 'close')

  if (address === null || typeof address === 'string') {
    throw new Error('The system gave no port to the test database')
  }

  return address.port
}

const databaseUrl = `postgresql://test:test@127.0.0.1:${await findFreePort()}/petit-meme`

export default defineConfig({
  plugins: [classTables()],
  resolve: {
    tsconfigPaths: true
  },
  test: {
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
    sequence: { shuffle: { files: true, tests: true } },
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
          exclude: [DATABASE_TESTS]
        }
      },
      {
        extends: true,
        test: {
          name: 'database',
          include: [DATABASE_TESTS],
          env: { DATABASE_URL: databaseUrl },
          globalSetup: ['./vitest.database.ts'],
          setupFiles: ['./vitest.database-setup.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 1 }
        }
      }
    ]
  }
})
