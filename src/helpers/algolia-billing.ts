import {
  ALGOLIA_BILLING_DAY_OF_MONTH,
  ALGOLIA_FREE_SEARCH_REQUESTS_PER_BILLING_PERIOD,
  ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD,
  ALGOLIA_SEARCH_REQUESTS_PER_BILLED_BATCH,
  ALGOLIA_USD_PER_BILLED_BATCH,
  type AlgoliaPeriodUsage
} from '~/constants/algolia'

export type DailySearchRequests = {
  day: Date
  count: number
}

type UsageWindow = {
  start: Date
  end: Date
}

export const resolveBillingPeriodStart = (now: Date) => {
  const isPastBillingDay = now.getUTCDate() >= ALGOLIA_BILLING_DAY_OF_MONTH

  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - (isPastBillingDay ? 0 : 1),
      ALGOLIA_BILLING_DAY_OF_MONTH
    )
  )
}

const resolveNextBillingPeriodStart = (now: Date) => {
  const periodStart = resolveBillingPeriodStart(now)

  return new Date(
    Date.UTC(
      periodStart.getUTCFullYear(),
      periodStart.getUTCMonth() + 1,
      ALGOLIA_BILLING_DAY_OF_MONTH
    )
  )
}

export const sumSearchRequestsWithin = (
  dailySearchRequests: readonly DailySearchRequests[],
  { start, end }: UsageWindow
) => {
  return dailySearchRequests.reduce((total, { day, count }) => {
    return day >= start && day < end ? total + count : total
  }, 0)
}

const estimateSearchRequestsCostUsd = (searchRequests: number) => {
  const billedSearchRequests = Math.max(
    0,
    searchRequests - ALGOLIA_FREE_SEARCH_REQUESTS_PER_BILLING_PERIOD
  )

  return (
    Math.ceil(billedSearchRequests / ALGOLIA_SEARCH_REQUESTS_PER_BILLED_BATCH) *
    ALGOLIA_USD_PER_BILLED_BATCH
  )
}

export const buildPeriodUsage = (
  dailySearchRequests: readonly DailySearchRequests[],
  now: Date
): AlgoliaPeriodUsage => {
  const periodStart = resolveBillingPeriodStart(now)
  const nextPeriodStart = resolveNextBillingPeriodStart(now)
  const searchRequests = sumSearchRequestsWithin(dailySearchRequests, {
    start: periodStart,
    end: nextPeriodStart
  })

  return {
    searchRequests,
    cap: ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD,
    estimatedCostUsd: estimateSearchRequestsCostUsd(searchRequests),
    capCostUsd: estimateSearchRequestsCostUsd(
      ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD
    ),
    periodStart,
    nextPeriodStart
  }
}
