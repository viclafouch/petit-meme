import { serverEnv } from '~/env/server.server'
import { matchIsE2eDatabaseInUse } from './env'
import { truncateTables } from './truncate-tables'

export const clearDatabase = async () => {
  if (!matchIsE2eDatabaseInUse()) {
    throw new Error(
      'DATABASE_URL does not come from .env.e2e: refusing to empty a database the suite does not own.'
    )
  }

  await truncateTables(serverEnv.DATABASE_URL)
}
