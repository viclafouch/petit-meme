import type { ExportBudgetRule } from '~/constants/export-budget'

export const EXPORT_BUDGET_KEYS = {
  visitor: (ip: string) => {
    return `ip:${ip}`
  },
  account: (userId: string) => {
    return `user:${userId}`
  }
} as const

export type ExportBudgetEntry = {
  windowStartedAt: Date
  count: number
  burstStartedAt: Date
  burstCount: number
  strikes: number
  lastStrikeAt: Date | null
  blockedUntil: Date | null
}

type ExportBudgetDecision =
  | { isAllowed: true; entry: ExportBudgetEntry }
  | {
      isAllowed: false
      isNewlyBlocked: boolean
      retryAfterMs: number
      entry: ExportBudgetEntry
    }

type DecideExportBudgetParams = {
  entry: ExportBudgetEntry | null
  rule: ExportBudgetRule
  now: Date
}

const EMPTY_ENTRY = {
  count: 0,
  burstCount: 0,
  strikes: 0,
  lastStrikeAt: null,
  blockedUntil: null
} as const satisfies Partial<ExportBudgetEntry>

const matchIsWindowOver = (startedAt: Date, windowMs: number, now: Date) => {
  return now.getTime() - startedAt.getTime() >= windowMs
}

const restartOverWindows = (
  entry: ExportBudgetEntry,
  rule: ExportBudgetRule,
  now: Date
): ExportBudgetEntry => {
  const isWindowOver = matchIsWindowOver(
    entry.windowStartedAt,
    rule.windowMs,
    now
  )
  const isBurstOver = matchIsWindowOver(
    entry.burstStartedAt,
    rule.burstWindowMs,
    now
  )

  const isStrikeForgotten =
    entry.lastStrikeAt !== null &&
    matchIsWindowOver(entry.lastStrikeAt, rule.strikeMemoryMs, now)

  return {
    ...entry,
    ...(isWindowOver ? { windowStartedAt: now, count: 0 } : {}),
    ...(isBurstOver ? { burstStartedAt: now, burstCount: 0 } : {}),
    ...(isStrikeForgotten ? { strikes: 0, lastStrikeAt: null } : {})
  }
}

export const decideExportBudget = ({
  entry: storedEntry,
  rule,
  now
}: DecideExportBudgetParams): ExportBudgetDecision => {
  if (storedEntry?.blockedUntil && storedEntry.blockedUntil > now) {
    return {
      isAllowed: false,
      isNewlyBlocked: false,
      retryAfterMs: storedEntry.blockedUntil.getTime() - now.getTime(),
      entry: storedEntry
    }
  }

  const entry = restartOverWindows(
    storedEntry ?? {
      ...EMPTY_ENTRY,
      windowStartedAt: now,
      burstStartedAt: now
    },
    rule,
    now
  )

  const spentWindowEnds = [
    entry.count >= rule.maxPerWindow
      ? entry.windowStartedAt.getTime() + rule.windowMs
      : null,
    entry.burstCount >= rule.maxPerBurst
      ? entry.burstStartedAt.getTime() + rule.burstWindowMs
      : null
  ].filter((windowEnd) => {
    return windowEnd !== null
  })

  if (spentWindowEnds.length > 0) {
    const strikes = entry.strikes + 1
    const penaltyMs =
      rule.blockMsByStrike[
        Math.min(strikes, rule.blockMsByStrike.length) - 1
      ] ?? 0
    const blockedUntil = new Date(
      Math.max(...spentWindowEnds, now.getTime() + penaltyMs)
    )

    return {
      isAllowed: false,
      isNewlyBlocked: true,
      retryAfterMs: blockedUntil.getTime() - now.getTime(),
      entry: { ...entry, strikes, lastStrikeAt: now, blockedUntil }
    }
  }

  return {
    isAllowed: true,
    entry: {
      ...entry,
      count: entry.count + 1,
      burstCount: entry.burstCount + 1
    }
  }
}
