import { STRIKE_MEMORY_MS } from '~/constants/export-guard'
import { DAY, MINUTE } from '~/constants/time'
import type { ExportGuardRules } from '~/env/export-guard-rules'

export const EXPORT_RATE_KEYS = {
  visitor: (ip: string) => {
    return `ip:${ip}`
  },
  account: (userId: string) => {
    return `user:${userId}`
  }
} as const

export type ExportRateEntry = {
  windowsStartedAt: readonly Date[]
  windowsLeft: readonly number[]
  dayStartedAt: Date
  dayCount: number
  strikes: number
  lastStrikeAt: Date | null
  blockedUntil: Date | null
}

export const UNKNOWN_REQUESTER_ENTRY = {
  windowsStartedAt: [],
  windowsLeft: [],
  dayStartedAt: new Date(0),
  dayCount: 0,
  strikes: 0,
  lastStrikeAt: null,
  blockedUntil: null
} satisfies ExportRateEntry

type DecideExportRateParams = {
  entry: ExportRateEntry
  rules: ExportGuardRules
  now: Date
  random?: () => number
}

const matchIsOver = (startedAt: Date, durationMs: number, now: Date) => {
  return now.getTime() - startedAt.getTime() >= durationMs
}

const renewOverWindows = ({
  entry,
  rules,
  now,
  random = Math.random
}: DecideExportRateParams): ExportRateEntry => {
  const isStrikeForgotten =
    entry.lastStrikeAt !== null &&
    matchIsOver(entry.lastStrikeAt, STRIKE_MEMORY_MS, now)
  const strikes = isStrikeForgotten ? 0 : entry.strikes

  const windows = rules.windows.map(({ minutes, exports }, index) => {
    const startedAt = entry.windowsStartedAt[index]
    const left = entry.windowsLeft[index]

    if (
      startedAt !== undefined &&
      left !== undefined &&
      !matchIsOver(startedAt, minutes * MINUTE, now)
    ) {
      return { startedAt, left }
    }

    const drawnLimit = exports * (1 + rules.spread * random())

    return {
      startedAt: now,
      left: Math.max(1, Math.floor(drawnLimit / 2 ** strikes))
    }
  })
  const isDayOver = matchIsOver(entry.dayStartedAt, DAY, now)

  return {
    ...entry,
    strikes,
    windowsStartedAt: windows.map(({ startedAt }) => {
      return startedAt
    }),
    windowsLeft: windows.map(({ left }) => {
      return left
    }),
    dayStartedAt: isDayOver ? now : entry.dayStartedAt,
    dayCount: isDayOver ? 0 : entry.dayCount
  }
}

type BlockRequesterParams = {
  entry: ExportRateEntry
  rules: ExportGuardRules
  now: Date
}

const blockRequester = ({
  entry,
  rules,
  now
}: BlockRequesterParams): ExportRateEntry => {
  const { windows, blockMinutes } = rules
  const penaltyMinutes =
    blockMinutes[Math.min(entry.strikes, blockMinutes.length - 1)] ?? 0
  const spentWindowEnds = windows.flatMap(({ minutes }, index) => {
    const startedAt = entry.windowsStartedAt[index]

    return startedAt !== undefined && entry.windowsLeft[index] === 0
      ? [startedAt.getTime() + minutes * MINUTE]
      : []
  })

  return {
    ...entry,
    strikes: entry.strikes + 1,
    lastStrikeAt: now,
    blockedUntil: new Date(
      Math.max(now.getTime() + penaltyMinutes * MINUTE, ...spentWindowEnds)
    )
  }
}

export const decideExportRate = (params: DecideExportRateParams) => {
  const { entry: storedEntry, rules, now } = params

  if (storedEntry.blockedUntil && storedEntry.blockedUntil > now) {
    return {
      isAllowed: false,
      isNewlyBlocked: false,
      isUnusualDay: false,
      entry: storedEntry
    } as const
  }

  const entry = renewOverWindows(params)

  if (entry.windowsLeft.includes(0)) {
    return {
      isAllowed: false,
      isNewlyBlocked: true,
      isUnusualDay: false,
      entry: blockRequester({ entry, rules, now })
    } as const
  }

  const dayCount = entry.dayCount + 1

  return {
    isAllowed: true,
    isNewlyBlocked: false,
    isUnusualDay: dayCount === rules.alertPerDay,
    entry: {
      ...entry,
      windowsLeft: entry.windowsLeft.map((left) => {
        return left - 1
      }),
      dayCount
    }
  } as const
}
