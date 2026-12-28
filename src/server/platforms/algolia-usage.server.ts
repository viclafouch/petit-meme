import { z } from 'zod'
import { DAY } from '~/constants/time'
import { serverEnv } from '~/env/server.server'
import {
  buildPeriodUsage,
  type DailySearchRequests,
  resolveBillingPeriodStart
} from '~/helpers/algolia-billing'
import { truncateToUtcDay } from '~/helpers/date'

const ALGOLIA_USAGE_ORIGIN = 'https://usage.algolia.com'

const USAGE_TIMEOUT_MS = 10_000

const USAGE_RESPONSE_SCHEMA = z.object({
  total_search_requests: z.array(z.object({ t: z.number(), v: z.number() }))
})

const toEndOfUtcDay = (date: Date) => {
  return new Date(truncateToUtcDay(date).getTime() + DAY - 1)
}

const buildUsageUrl = (start: Date, now: Date) => {
  const url = new URL(
    '/1/usage/total_search_requests',
    serverEnv.VITE_ALGOLIA_ORIGIN ?? ALGOLIA_USAGE_ORIGIN
  )
  url.searchParams.set('startDate', start.toISOString())
  url.searchParams.set('endDate', toEndOfUtcDay(now).toISOString())
  url.searchParams.set('granularity', 'daily')

  return url
}

const fetchDailySearchRequests = async (
  start: Date,
  now: Date
): Promise<DailySearchRequests[]> => {
  const response = await fetch(buildUsageUrl(start, now), {
    headers: {
      'X-Algolia-Application-Id': serverEnv.VITE_ALGOLIA_APP_ID,
      'X-Algolia-API-Key': serverEnv.ALGOLIA_ADMIN_KEY
    },
    signal: AbortSignal.timeout(USAGE_TIMEOUT_MS)
  })

  if (!response.ok) {
    throw new Error(`Algolia usage answered ${response.status}`)
  }

  const usage = USAGE_RESPONSE_SCHEMA.parse(await response.json())

  return usage.total_search_requests.map((point) => {
    return { day: new Date(point.t), count: point.v }
  })
}

type FetchSearchUsageParams = {
  now: Date
  since?: Date
}

export const fetchSearchUsage = async ({
  now,
  since
}: FetchSearchUsageParams) => {
  const periodStart = resolveBillingPeriodStart(now)
  const start = since === undefined || since > periodStart ? periodStart : since
  const dailySearchRequests = await fetchDailySearchRequests(start, now)

  return {
    dailySearchRequests,
    period: buildPeriodUsage(dailySearchRequests, now)
  }
}
