import { createServerOnlyFn } from '@tanstack/react-start'
import type { ExportBudgetRule } from '~/constants/export-budget'
import { prismaClient } from '~/db/client.server'
import {
  decideExportBudget,
  type ExportBudgetEntry
} from '~/helpers/export-budget'

const MAX_BLOCKED_KEYS_IN_MEMORY = 10_000

const blockedUntilByKey = new Map<string, number>()

const rememberBlockedKey = (key: string, blockedUntil: Date) => {
  blockedUntilByKey.delete(key)
  blockedUntilByKey.set(key, blockedUntil.getTime())

  const [oldestKey] = blockedUntilByKey.keys()

  if (blockedUntilByKey.size > MAX_BLOCKED_KEYS_IN_MEMORY && oldestKey) {
    blockedUntilByKey.delete(oldestKey)
  }
}

const readBlockedUntilInMemory = (key: string, now: Date) => {
  const blockedUntil = blockedUntilByKey.get(key)

  return blockedUntil !== undefined && blockedUntil > now.getTime()
    ? blockedUntil
    : null
}

export type ConsumeExportBudgetParams = {
  key: string
  rule: ExportBudgetRule
}

export const consumeExportBudget = createServerOnlyFn(
  async ({ key, rule }: ConsumeExportBudgetParams) => {
    const now = new Date()
    const blockedUntil = readBlockedUntilInMemory(key, now)

    if (blockedUntil !== null) {
      return {
        isAllowed: false,
        isNewlyBlocked: false,
        retryAfterMs: blockedUntil - now.getTime()
      } as const
    }

    const decision = await prismaClient.$transaction(async (transaction) => {
      const [entry] = await transaction.$queryRaw<ExportBudgetEntry[]>`
        SELECT
          window_started_at AS "windowStartedAt",
          count,
          burst_started_at AS "burstStartedAt",
          burst_count AS "burstCount",
          strikes,
          last_strike_at AS "lastStrikeAt",
          blocked_until AS "blockedUntil"
        FROM export_budget
        WHERE key = ${key}
        FOR UPDATE
      `
      const nextDecision = decideExportBudget({
        entry: entry ?? null,
        rule,
        now
      })

      if (nextDecision.entry !== entry) {
        await transaction.exportBudget.upsert({
          where: { key },
          create: { key, ...nextDecision.entry },
          update: nextDecision.entry
        })
      }

      return nextDecision
    })

    if (!decision.isAllowed && decision.entry.blockedUntil) {
      rememberBlockedKey(key, decision.entry.blockedUntil)
    }

    return decision
  }
)
