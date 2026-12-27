import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import { createPgPool } from '@prisma/orm-target-postgres/driver/runtime'
import { attachDatabasePool } from '@vercel/functions'
import { IS_PRODUCTION } from '~/constants/env'
import { SECOND } from '~/constants/time'
import { serverEnv } from '~/env/server.server'
import { databaseLogger } from '~/lib/logger'
import type { Contract } from './generated/contract'
import contractJson from './generated/contract.json' with { type: 'json' }

const DATABASE_POOL_MAX_CONNECTIONS = 5
const DATABASE_POOL_BILLED_IDLE_MS = SECOND
const DATABASE_WAKE_UP_MAX_MS = 5000
const TRANSACTION_MAX_MS = 5000
const PRISMA_SESSION_SETTINGS = { DateStyle: 'ISO' }

export const contract = contractFromJson<Contract>(contractJson)

const createDatabaseClient = () => {
  const pool = createPgPool(
    {
      connectionString: serverEnv.DATABASE_URL,
      max: DATABASE_POOL_MAX_CONNECTIONS,
      idleTimeoutMillis: DATABASE_POOL_BILLED_IDLE_MS,
      connectionTimeoutMillis: DATABASE_WAKE_UP_MAX_MS
    },
    PRISMA_SESSION_SETTINGS
  )

  attachDatabasePool(pool)

  return postgres({
    contract,
    pg: pool,
    log: databaseLogger,
    transactionOptions: { timeout: TRANSACTION_MAX_MS }
  })
}

declare global {
  var databaseClient: ReturnType<typeof createDatabaseClient> | undefined
}

export const db = globalThis.databaseClient ?? createDatabaseClient()

if (!IS_PRODUCTION) {
  globalThis.databaseClient = db
}
