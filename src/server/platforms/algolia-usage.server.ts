import { z } from 'zod'
import {
  ALGOLIA_BILLING_DAY_OF_MONTH,
  ALGOLIA_FREE_SEARCH_REQUESTS_PER_BILLING_PERIOD,
  ALGOLIA_SEARCH_REQUESTS_PER_BILLED_BATCH,
  ALGOLIA_USD_PER_BILLED_BATCH
} from '~/constants/algolia'
import { serverEnv } from '~/env/server.server'

const ALGOLIA_USAGE_ORIGIN = 'https://usage.algolia.com'

const USAGE_RESPONSE_SCHEMA = z.object({
  total_search_requests: z.array(z.object({ t: z.number(), v: z.number() }))
})

type DailySearchRequests = {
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

export const resolveNextBillingPeriodStart = (now: Date) => {
  const periodStart = resolveBillingPeriodStart(now)

  return new Date(
    Date.UTC(
      periodStart.getUTCFullYear(),
      periodStart.getUTCMonth() + 1,
      ALGOLIA_BILLING_DAY_OF_MONTH
    )
  )
}

const resolveEndOfUtcDay = (now: Date) => {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - 1
  )
}

const buildUsageUrl = ({ start, end }: UsageWindow) => {
  const url = new URL(
    '/1/usage/total_search_requests',
    serverEnv.VITE_ALGOLIA_ORIGIN ?? ALGOLIA_USAGE_ORIGIN
  )
  url.searchParams.set('startDate', start.toISOString())
  url.searchParams.set('endDate', resolveEndOfUtcDay(end).toISOString())
  url.searchParams.set('granularity', 'daily')

  return url
}

export const fetchDailySearchRequests = async (
  window: UsageWindow
): Promise<DailySearchRequests[]> => {
  const response = await fetch(buildUsageUrl(window), {
    headers: {
      'X-Algolia-Application-Id': serverEnv.VITE_ALGOLIA_APP_ID,
      'X-Algolia-API-Key': serverEnv.ALGOLIA_ADMIN_KEY
    }
  })

  if (!response.ok) {
    throw new Error(`Algolia usage answered ${response.status}`)
  }

  const usage = USAGE_RESPONSE_SCHEMA.parse(await response.json())

  return usage.total_search_requests.map((point) => {
    return { day: new Date(point.t), count: point.v }
  })
}

export const sumSearchRequestsWithin = (
  dailySearchRequests: readonly DailySearchRequests[],
  { start, end }: UsageWindow
) => {
  return dailySearchRequests.reduce((total, { day, count }) => {
    return day >= start && day < end ? total + count : total
  }, 0)
}

export const estimateSearchRequestsCostUsd = (searchRequests: number) => {
  const billedSearchRequests = Math.max(
    0,
    searchRequests - ALGOLIA_FREE_SEARCH_REQUESTS_PER_BILLING_PERIOD
  )

  return (
    Math.ceil(billedSearchRequests / ALGOLIA_SEARCH_REQUESTS_PER_BILLED_BATCH) *
    ALGOLIA_USD_PER_BILLED_BATCH
  )
}
