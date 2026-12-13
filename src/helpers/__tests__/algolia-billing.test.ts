import { describe, expect, it } from 'vitest'
import {
  buildPeriodUsage,
  resolveBillingPeriodStart,
  sumSearchRequestsWithin
} from '~/helpers/algolia-billing'

const NOVEMBER_INVOICE_SEARCH_REQUESTS = 387_780
const NOVEMBER_INVOICE_USD = 189
const FREE_SEARCH_REQUESTS = 10_000
const USD_PER_BATCH = 0.5
const DAYS_INSIDE_WINDOW_TOTAL = 110
const PERIOD_DAY = new Date('2026-11-20T00:00:00.000Z')

describe('resolveBillingPeriodStart', () => {
  it('should start the period on the billing day of the month', () => {
    const start = resolveBillingPeriodStart(
      new Date('2026-12-20T10:00:00.000Z')
    )

    expect(start.toISOString()).toBe('2026-12-13T00:00:00.000Z')
  })

  it('should start the period on the billing day itself', () => {
    const start = resolveBillingPeriodStart(
      new Date('2026-12-13T00:00:00.000Z')
    )

    expect(start.toISOString()).toBe('2026-12-13T00:00:00.000Z')
  })

  it('should start the period in the previous month before the billing day', () => {
    const start = resolveBillingPeriodStart(
      new Date('2026-12-12T23:59:59.000Z')
    )

    expect(start.toISOString()).toBe('2026-11-13T00:00:00.000Z')
  })

  it('should start the period in the previous year in early January', () => {
    const start = resolveBillingPeriodStart(
      new Date('2027-01-05T08:00:00.000Z')
    )

    expect(start.toISOString()).toBe('2026-12-13T00:00:00.000Z')
  })
})

describe('sumSearchRequestsWithin', () => {
  it('should count only the days inside the window', () => {
    const total = sumSearchRequestsWithin(
      [
        { day: new Date('2026-12-12T00:00:00.000Z'), count: 1 },
        { day: new Date('2026-12-13T00:00:00.000Z'), count: 10 },
        { day: new Date('2026-12-14T00:00:00.000Z'), count: 100 },
        { day: new Date('2026-12-15T00:00:00.000Z'), count: 1000 }
      ],
      {
        start: new Date('2026-12-13T00:00:00.000Z'),
        end: new Date('2026-12-15T00:00:00.000Z')
      }
    )

    expect(total).toBe(DAYS_INSIDE_WINDOW_TOTAL)
  })
})

describe('buildPeriodUsage', () => {
  it('should count only the current billing period', () => {
    const usage = buildPeriodUsage(
      [
        { day: new Date('2026-12-06T00:00:00.000Z'), count: 1 },
        { day: new Date('2026-12-13T00:00:00.000Z'), count: 10 },
        { day: new Date('2026-12-20T00:00:00.000Z'), count: 100 }
      ],
      new Date('2026-12-20T10:00:00.000Z')
    )

    expect(usage).toMatchObject({
      searchRequests: DAYS_INSIDE_WINDOW_TOTAL,
      periodStart: new Date('2026-12-13T00:00:00.000Z'),
      nextPeriodStart: new Date('2027-01-13T00:00:00.000Z')
    })
  })

  it('should bill nothing within the free search requests', () => {
    const usage = buildPeriodUsage(
      [{ day: PERIOD_DAY, count: FREE_SEARCH_REQUESTS }],
      PERIOD_DAY
    )

    expect(usage.estimatedCostUsd).toBe(0)
  })

  it('should bill a started batch of a thousand as a whole one', () => {
    const usage = buildPeriodUsage(
      [{ day: PERIOD_DAY, count: FREE_SEARCH_REQUESTS + 1 }],
      PERIOD_DAY
    )

    expect(usage.estimatedCostUsd).toBe(USD_PER_BATCH)
  })

  it('should match the November invoice', () => {
    const usage = buildPeriodUsage(
      [{ day: PERIOD_DAY, count: NOVEMBER_INVOICE_SEARCH_REQUESTS }],
      PERIOD_DAY
    )

    expect(usage.estimatedCostUsd).toBe(NOVEMBER_INVOICE_USD)
  })
})
