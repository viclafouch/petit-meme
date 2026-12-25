import { beforeEach, inject } from 'vitest'
import { truncateTables } from './e2e/truncate-tables'

const databaseUrl = inject('databaseUrl')

// oxlint-disable-next-line node/no-process-env -- the app opens its client on the validated environment, read from here when a test imports it
process.env.DATABASE_URL = databaseUrl

beforeEach(async () => {
  await truncateTables(databaseUrl)
})
