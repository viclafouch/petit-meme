import { describe, expect, it } from 'vitest'
import type { ExportBudgetRule } from '~/constants/export-budget'
import {
  DAY,
  DAYS_PER_WEEK,
  FIVE_MINUTES_MS,
  HOUR,
  TEN_MINUTES_MS
} from '~/constants/time'
import {
  decideExportBudget,
  type ExportBudgetEntry
} from '~/helpers/export-budget'

const NOW = new Date('2026-12-15T12:00:00.000Z')

const SECOND_PENALTY_HOURS = 3

const RULE = {
  maxPerWindow: 5,
  windowMs: DAY,
  maxPerBurst: 3,
  burstWindowMs: FIVE_MINUTES_MS,
  blockMsByStrike: [TEN_MINUTES_MS, SECOND_PENALTY_HOURS * HOUR, DAY],
  strikeMemoryMs: DAYS_PER_WEEK * DAY
} as const satisfies ExportBudgetRule

const PRIOR_STRIKE_COUNTS = Array.from(
  { length: RULE.blockMsByStrike.length },
  (_, index) => {
    return index + 1
  }
)

const msUntil = (isoDate: string) => {
  return new Date(isoDate).getTime() - NOW.getTime()
}

const WINDOW_START = new Date('2026-12-15T09:00:00.000Z')
const BURST_START = new Date('2026-12-15T11:58:00.000Z')

const buildEntry = (overrides: Partial<ExportBudgetEntry> = {}) => {
  return {
    windowStartedAt: WINDOW_START,
    count: 1,
    burstStartedAt: BURST_START,
    burstCount: 1,
    strikes: 0,
    lastStrikeAt: null,
    blockedUntil: null,
    ...overrides
  } satisfies ExportBudgetEntry
}

describe('decideExportBudget', () => {
  it('should allow the first export of a requester', () => {
    const decision = decideExportBudget({ entry: null, rule: RULE, now: NOW })

    expect(decision).toStrictEqual({
      isAllowed: true,
      entry: {
        windowStartedAt: NOW,
        count: 1,
        burstStartedAt: NOW,
        burstCount: 1,
        strikes: 0,
        lastStrikeAt: null,
        blockedUntil: null
      }
    })
  })

  it('should count each export inside the windows', () => {
    const decision = decideExportBudget({
      entry: buildEntry({ count: 2, burstCount: 1 }),
      rule: RULE,
      now: NOW
    })

    expect(decision).toStrictEqual({
      isAllowed: true,
      entry: buildEntry({ count: 3, burstCount: 2 })
    })
  })

  it('should start fresh windows once they are over', () => {
    const decision = decideExportBudget({
      entry: buildEntry({
        windowStartedAt: new Date('2026-12-14T11:00:00.000Z'),
        count: RULE.maxPerWindow,
        burstStartedAt: new Date('2026-12-15T11:50:00.000Z'),
        burstCount: RULE.maxPerBurst
      }),
      rule: RULE,
      now: NOW
    })

    expect(decision).toStrictEqual({
      isAllowed: true,
      entry: buildEntry({
        windowStartedAt: NOW,
        count: 1,
        burstStartedAt: NOW,
        burstCount: 1
      })
    })
  })

  it('should block a first burst past its limit for the first penalty', () => {
    const decision = decideExportBudget({
      entry: buildEntry({ count: 3, burstCount: RULE.maxPerBurst }),
      rule: RULE,
      now: NOW
    })

    expect(decision).toStrictEqual({
      isAllowed: false,
      isNewlyBlocked: true,
      retryAfterMs: TEN_MINUTES_MS,
      entry: buildEntry({
        count: 3,
        burstCount: RULE.maxPerBurst,
        strikes: 1,
        lastStrikeAt: NOW,
        blockedUntil: new Date('2026-12-15T12:10:00.000Z')
      })
    })
  })

  it('should block a spent daily budget until its window ends', () => {
    const decision = decideExportBudget({
      entry: buildEntry({ count: RULE.maxPerWindow, burstCount: 1 }),
      rule: RULE,
      now: NOW
    })

    expect(decision).toStrictEqual({
      isAllowed: false,
      isNewlyBlocked: true,
      retryAfterMs: msUntil('2026-12-16T09:00:00.000Z'),
      entry: buildEntry({
        count: RULE.maxPerWindow,
        burstCount: 1,
        strikes: 1,
        lastStrikeAt: NOW,
        blockedUntil: new Date('2026-12-16T09:00:00.000Z')
      })
    })
  })

  it('should keep refusing a blocked requester without counting again', () => {
    const blockedEntry = buildEntry({
      count: 3,
      burstCount: RULE.maxPerBurst,
      strikes: 1,
      lastStrikeAt: new Date('2026-12-15T11:55:00.000Z'),
      blockedUntil: new Date('2026-12-15T12:05:00.000Z')
    })

    const decision = decideExportBudget({
      entry: blockedEntry,
      rule: RULE,
      now: NOW
    })

    expect(decision).toStrictEqual({
      isAllowed: false,
      isNewlyBlocked: false,
      retryAfterMs: msUntil('2026-12-15T12:05:00.000Z'),
      entry: blockedEntry
    })
  })

  it('should block longer at each repeat breach, up to the last penalty', () => {
    const blockedUntilByStrikes = PRIOR_STRIKE_COUNTS.map((strikes) => {
      const decision = decideExportBudget({
        entry: buildEntry({
          burstCount: RULE.maxPerBurst,
          strikes,
          lastStrikeAt: new Date('2026-12-14T12:00:00.000Z')
        }),
        rule: RULE,
        now: NOW
      })

      return decision.entry.blockedUntil
    })

    expect(blockedUntilByStrikes).toStrictEqual([
      new Date('2026-12-15T15:00:00.000Z'),
      new Date('2026-12-16T12:00:00.000Z'),
      new Date('2026-12-16T12:00:00.000Z')
    ])
  })

  it('should forget past breaches after a quiet stretch', () => {
    const decision = decideExportBudget({
      entry: buildEntry({
        burstCount: RULE.maxPerBurst,
        strikes: 2,
        lastStrikeAt: new Date('2026-12-08T11:00:00.000Z')
      }),
      rule: RULE,
      now: NOW
    })

    expect(decision.entry).toMatchObject({
      strikes: 1,
      blockedUntil: new Date('2026-12-15T12:10:00.000Z')
    })
  })
})
