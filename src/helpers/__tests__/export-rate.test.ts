import { describe, expect, it } from 'vitest'
import {
  DAY,
  DAYS_PER_WEEK,
  FIVE_MINUTES_MS,
  HOUR,
  MINUTE,
  SECOND
} from '~/constants/time'
import type { ExportGuardRules } from '~/env/export-guard-rules'
import {
  decideExportRate,
  type ExportRateEntry,
  UNKNOWN_REQUESTER_ENTRY
} from '~/helpers/export-rate'

const START = new Date('2026-12-21T12:00:00.000Z')

const SHORT_LIMIT = 10
const BLOCK_STEP_MINUTES = 20
const LONGEST_BLOCK_MINUTES = 60

const RULES = {
  windows: [
    { minutes: 5, exports: SHORT_LIMIT },
    { minutes: 60, exports: 25 }
  ],
  spread: 0.5,
  blockMinutes: [
    BLOCK_STEP_MINUTES,
    2 * BLOCK_STEP_MINUTES,
    LONGEST_BLOCK_MINUTES
  ],
  alertPerDay: 60
} satisfies ExportGuardRules

const PERSON_PACE_MS = 180_000
const PAST_THE_LAST_BLOCK = 3
const LOWEST_DRAW = 0
const HIGHEST_DRAW = 0.999

type ExportEveryParams = {
  intervalMs: number
  durationMs: number
  random?: number
  entry?: ExportRateEntry
  startsAt?: Date
}

const exportEvery = ({
  intervalMs,
  durationMs,
  random = LOWEST_DRAW,
  entry = UNKNOWN_REQUESTER_ENTRY,
  startsAt = START
}: ExportEveryParams) => {
  const attempts = Array.from(
    { length: Math.floor(durationMs / intervalMs) },
    (_, index) => {
      return new Date(startsAt.getTime() + index * intervalMs)
    }
  )

  return attempts.reduce(
    (state, now) => {
      const decision = decideExportRate({
        entry: state.entry,
        rules: RULES,
        now,
        random: () => {
          return random
        }
      })

      return {
        entry: decision.entry,
        allowed: state.allowed + Number(decision.isAllowed),
        blockedAt:
          state.blockedAt ??
          (decision.isAllowed ? null : now.getTime() - startsAt.getTime()),
        alerts: state.alerts + Number(decision.isUnusualDay)
      }
    },
    { entry, allowed: 0, blockedAt: null as number | null, alerts: 0 }
  )
}

const buildBlockedEntry = (strikes: number): ExportRateEntry => {
  return { ...UNKNOWN_REQUESTER_ENTRY, strikes, lastStrikeAt: START }
}

const readBlockMs = (strikes: number) => {
  const { entry } = exportEvery({
    intervalMs: SECOND,
    durationMs: MINUTE,
    entry: buildBlockedEntry(strikes)
  })

  return (
    (entry.blockedUntil?.getTime() ?? 0) - (entry.lastStrikeAt?.getTime() ?? 0)
  )
}

describe('decideExportRate', () => {
  it('should let a person export at their own pace all day long', () => {
    const { blockedAt } = exportEvery({
      intervalMs: PERSON_PACE_MS,
      durationMs: DAY
    })

    expect(blockedAt).toBeNull()
  })

  it('should block a script that exports in a burst', () => {
    const { allowed, blockedAt } = exportEvery({
      intervalMs: SECOND,
      durationMs: MINUTE
    })

    expect(allowed).toBe(SHORT_LIMIT)
    expect(blockedAt).toBe(SHORT_LIMIT * SECOND)
  })

  it('should block a script that stays just under the short limit', () => {
    const { blockedAt } = exportEvery({
      intervalMs: FIVE_MINUTES_MS / (SHORT_LIMIT - 1),
      durationMs: HOUR
    })

    expect(blockedAt).toBeLessThan(HOUR / 2)
  })

  it('should not hold a limit a script can measure once and rely on', () => {
    const [lowest, highest] = [LOWEST_DRAW, HIGHEST_DRAW].map((random) => {
      return exportEvery({ intervalMs: SECOND, durationMs: MINUTE, random })
        .allowed
    })

    expect(lowest).toBe(SHORT_LIMIT)
    expect(highest).toBeGreaterThan(SHORT_LIMIT)
  })

  it('should allow fewer exports after each block', () => {
    const [neverBlocked, blockedOnce, blockedTwice] = [0, 1, 2].map(
      (strikes) => {
        return exportEvery({
          intervalMs: SECOND,
          durationMs: MINUTE,
          entry: buildBlockedEntry(strikes)
        }).allowed
      }
    )

    expect({ neverBlocked, blockedOnce, blockedTwice }).toStrictEqual({
      neverBlocked: 10,
      blockedOnce: 5,
      blockedTwice: 2
    })
  })

  it('should block longer at each repeat, up to the longest block', () => {
    const [first, second, third, later] = [0, 1, 2, PAST_THE_LAST_BLOCK].map(
      readBlockMs
    )

    expect({ first, second, third, later }).toStrictEqual({
      first: 1_200_000,
      second: 2_400_000,
      third: 3_600_000,
      later: 3_600_000
    })
  })

  it('should forget past blocks after a quiet week', () => {
    const { allowed } = exportEvery({
      intervalMs: SECOND,
      durationMs: MINUTE,
      entry: buildBlockedEntry(2),
      startsAt: new Date(START.getTime() + DAYS_PER_WEEK * DAY)
    })

    expect(allowed).toBe(SHORT_LIMIT)
  })

  it('should alert once a day on a patient script that no limit blocks', () => {
    const { blockedAt, alerts } = exportEvery({
      intervalMs: PERSON_PACE_MS,
      durationMs: DAY
    })

    expect(blockedAt).toBeNull()
    expect(alerts).toBe(1)
  })
})
