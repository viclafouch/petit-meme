import { beforeEach } from 'vitest'
import { serverEnv } from '~/env/server.server'
import { truncateTables } from './e2e/truncate-tables'

beforeEach(async () => {
  await truncateTables(serverEnv.DATABASE_URL)
})
