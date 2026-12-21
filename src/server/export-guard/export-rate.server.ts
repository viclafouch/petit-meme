import { createServerOnlyFn } from '@tanstack/react-start'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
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
  transaction: Prisma.TransactionClient,
  key: string
): Promise<ExportRateEntry> => {
  await transaction.exportRate.createMany({
    data: [{ key, ...UNKNOWN_REQUESTER_ENTRY }],
    skipDuplicates: true
  })
  await transaction.$executeRaw`SELECT 1 FROM export_rate WHERE key = ${key} FOR UPDATE`

  return transaction.exportRate.findUniqueOrThrow({
    where: { key },
    omit: { key: true, updatedAt: true }
  })
}

export const consumeExportRate = createServerOnlyFn(async (key: string) => {
  const now = new Date()

  if (matchIsBlockedInMemory(key, now)) {
    return { isAllowed: false, isNewlyBlocked: false } as const
  }

  const decision = await prismaClient.$transaction(async (transaction) => {
    const nextDecision = decideExportRate({
      entry: await lockEntry(transaction, key),
      rules: serverEnv.EXPORT_GUARD_RULES,
      now
    })

    if (nextDecision.isAllowed || nextDecision.isNewlyBlocked) {
      await transaction.exportRate.update({
        where: { key },
        data: nextDecision.entry
      })
    }

    return nextDecision
  })

  if (!decision.isAllowed && decision.entry.blockedUntil) {
    rememberBlockedKey(key, decision.entry.blockedUntil)
  }

  return decision
})
