import { createServerOnlyFn } from '@tanstack/react-start'
import { db } from '~/db/client.server'
import type { Transaction } from '~/db/types'
import { serverEnv } from '~/env/server.server'
import {
  decideExportRate,
  type ExportRateEntry,
  UNKNOWN_REQUESTER_ENTRY
} from '~/helpers/export-rate'

const MAX_BLOCKED_KEYS_IN_MEMORY = 10_000

const blockedUntilByKey = new Map<string, Date>()

const rememberBlockedKey = (key: string, blockedUntil: Date) => {
  blockedUntilByKey.delete(key)
  blockedUntilByKey.set(key, blockedUntil)

  const [oldestKey] = blockedUntilByKey.keys()

  if (blockedUntilByKey.size > MAX_BLOCKED_KEYS_IN_MEMORY && oldestKey) {
    blockedUntilByKey.delete(oldestKey)
  }
}

const matchIsBlockedInMemory = (key: string, now: Date) => {
  const blockedUntil = blockedUntilByKey.get(key)

  return blockedUntil !== undefined && blockedUntil > now
}

const lockEntry = async (
  transaction: Transaction,
  key: string
): Promise<ExportRateEntry> => {
  const { ExportRate } = transaction.orm.public

  await ExportRate.createAndCount([{ key, ...UNKNOWN_REQUESTER_ENTRY }], {
    onConflict: 'skip'
  })

  return ExportRate.whereUnique({ key })
    .select(
      'windowsStartedAt',
      'windowsLeft',
      'dayStartedAt',
      'dayCount',
      'strikes',
      'lastStrikeAt',
      'blockedUntil'
    )
    .forUpdate()
    .firstOrThrow()
}

export const consumeExportRate = createServerOnlyFn(async (key: string) => {
  const now = new Date()

  if (matchIsBlockedInMemory(key, now)) {
    return { isAllowed: false, isNewlyBlocked: false } as const
  }

  const decision = await db.transaction(async (transaction) => {
    const nextDecision = decideExportRate({
      entry: await lockEntry(transaction, key),
      rules: serverEnv.EXPORT_GUARD_RULES,
      now
    })

    if (nextDecision.isAllowed || nextDecision.isNewlyBlocked) {
      await transaction.orm.public.ExportRate.where({ key }).updateAndCount(
        nextDecision.entry
      )
    }

    return nextDecision
  })

  if (!decision.isAllowed && decision.entry.blockedUntil) {
    rememberBlockedKey(key, decision.entry.blockedUntil)
  }

  return decision
})
