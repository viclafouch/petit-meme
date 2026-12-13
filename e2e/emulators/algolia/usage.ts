import { http, HttpResponse } from 'msw/http'
import { z } from 'zod'
import {
  answerAlgoliaCall,
  authorize,
  refuse,
  refuseUnimplemented
} from './api'
import type { AlgoliaStore } from './store'

const SUPPORTED_STATISTIC = 'total_search_requests'

const USAGE_QUERY_SCHEMA = z.object({
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
  granularity: z.enum(['hourly', 'daily']).default('daily')
})

const startOfUtcDay = (date: Date) => {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

export const buildUsageHandler = (store: AlgoliaStore) => {
  return http.get('/1/usage/:statistic', ({ request, params }) => {
    return answerAlgoliaCall(() => {
      authorize(request, 'usage')

      if (params.statistic !== SUPPORTED_STATISTIC) {
        return refuseUnimplemented(
          `the usage statistic ${String(params.statistic)}`
        )
      }

      const query = USAGE_QUERY_SCHEMA.safeParse(
        Object.fromEntries(new URL(request.url).searchParams)
      )

      if (!query.success) {
        return refuse(`Invalid usage query: ${z.prettifyError(query.error)}`)
      }

      return HttpResponse.json({
        [SUPPORTED_STATISTIC]: [
          {
            t: startOfUtcDay(new Date()),
            v: store.readSearchRequestCount()
          }
        ]
      })
    })
  })
}
