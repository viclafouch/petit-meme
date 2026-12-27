import type { Transaction } from './types'

export const lockUntilTransactionEnds = async (
  transaction: Transaction,
  key: string
) => {
  await transaction.execute(
    transaction.raw
      .sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`
      .affectedCount()
      .build()
  )
}
