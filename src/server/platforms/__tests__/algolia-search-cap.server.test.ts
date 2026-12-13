import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD,
  ALGOLIA_SEARCH_REQUESTS_WARNING_SHARE_OF_CAP
} from '~/constants/algolia'
import { DAY, HOUR, SECOND } from '~/constants/time'
import { matchIsProductionDeployment } from '~/env/server.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { matchIsAlgoliaSearchCapped } from '~/server/platforms/algolia-search-cap.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'

vi.mock(import('~/env/server.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    matchIsProductionDeployment: vi.fn<typeof matchIsProductionDeployment>()
  }
})

vi.mock(import('~/server/platforms/resend.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    sendEmailInBackground: vi.fn<typeof sendEmailInBackground>()
  }
})

const NOW = new Date('2026-12-20T10:30:00.000Z')
const PERIOD_START = new Date('2026-12-13T00:00:00.000Z')
const FIRST_DAY_SEARCH_REQUESTS = 1000
const WARNING_SEARCH_REQUESTS =
  ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD *
  ALGOLIA_SEARCH_REQUESTS_WARNING_SHARE_OF_CAP

const answerUsage = (dailySearchRequests: number[]) => {
  return Response.json({
    total_search_requests: dailySearchRequests.map((value, index) => {
      return { t: PERIOD_START.getTime() + index * DAY, v: value }
    })
  })
}

const answerPeriodTotal = (searchRequests: number) => {
  return answerUsage([
    FIRST_DAY_SEARCH_REQUESTS,
    searchRequests - FIRST_DAY_SEARCH_REQUESTS
  ])
}

const readSentIdempotencyKeys = () => {
  return vi.mocked(sendEmailInBackground).mock.calls.map(([params]) => {
    return params.idempotencyKey
  })
}

describe('matchIsAlgoliaSearchCapped', () => {
  const fetchUsage = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
    vi.stubEnv('RUNTIME_CACHE_DISABLE_BUILD_CACHE', 'true')
    vi.stubGlobal('fetch', fetchUsage)
    vi.mocked(matchIsProductionDeployment).mockReturnValue(true)
  })

  afterEach(async () => {
    await invalidateAlgoliaCache()
    fetchUsage.mockReset()
    vi.mocked(sendEmailInBackground).mockReset()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })

  it('should keep Algolia while the period stays under the cap', async () => {
    fetchUsage.mockResolvedValue(
      answerPeriodTotal(ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD - 1)
    )

    expect(await matchIsAlgoliaSearchCapped()).toBe(false)
  })

  it('should leave Algolia once the period reaches the cap', async () => {
    fetchUsage.mockResolvedValue(
      answerPeriodTotal(ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD)
    )

    expect(await matchIsAlgoliaSearchCapped()).toBe(true)
  })

  it('should ask for the billing period up to the end of the UTC day', async () => {
    fetchUsage.mockResolvedValue(answerUsage([0]))

    await matchIsAlgoliaSearchCapped()

    expect(fetchUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        search:
          '?startDate=2026-12-13T00%3A00%3A00.000Z&endDate=2026-12-20T23%3A59%3A59.999Z&granularity=daily'
      }),
      expect.anything()
    )
  })

  it('should keep Algolia when the usage check fails', async () => {
    fetchUsage.mockResolvedValue(new Response(null, { status: 500 }))

    expect(await matchIsAlgoliaSearchCapped()).toBe(false)
  })

  it('should check the usage once an hour at most', async () => {
    fetchUsage.mockImplementation(async () => {
      return answerUsage([0])
    })
    await matchIsAlgoliaSearchCapped()

    vi.advanceTimersByTime(HOUR - SECOND)
    await matchIsAlgoliaSearchCapped()

    expect(fetchUsage).toHaveBeenCalledTimes(1)
  })

  it('should check the usage again after an hour', async () => {
    fetchUsage.mockImplementation(async () => {
      return answerUsage([0])
    })
    await matchIsAlgoliaSearchCapped()

    vi.advanceTimersByTime(HOUR + SECOND)
    await matchIsAlgoliaSearchCapped()

    expect(fetchUsage).toHaveBeenCalledTimes(2)
  })

  it('should write to the Creator nothing below the warning', async () => {
    fetchUsage.mockResolvedValue(answerPeriodTotal(WARNING_SEARCH_REQUESTS - 1))

    await matchIsAlgoliaSearchCapped()

    expect(sendEmailInBackground).not.toHaveBeenCalled()
  })

  it('should warn the Creator once per period past the warning', async () => {
    fetchUsage.mockResolvedValue(answerPeriodTotal(WARNING_SEARCH_REQUESTS))

    await matchIsAlgoliaSearchCapped()

    expect(readSentIdempotencyKeys()).toStrictEqual([
      'algolia-search-cap/warning/2026-12-13T00:00:00.000Z'
    ])
  })

  it('should tell the Creator once per period that the library left Algolia', async () => {
    fetchUsage.mockResolvedValue(
      answerPeriodTotal(ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD)
    )

    await matchIsAlgoliaSearchCapped()

    expect(readSentIdempotencyKeys()).toStrictEqual([
      'algolia-search-cap/capped/2026-12-13T00:00:00.000Z'
    ])
  })

  it('should tell the Creator once a day that the usage check fails', async () => {
    fetchUsage.mockResolvedValue(new Response(null, { status: 500 }))

    await matchIsAlgoliaSearchCapped()

    expect(readSentIdempotencyKeys()).toStrictEqual([
      'algolia-search-cap/check-failed/2026-12-20T00:00:00.000Z'
    ])
  })

  it('should write to the Creator from production only', async () => {
    vi.mocked(matchIsProductionDeployment).mockReturnValue(false)
    fetchUsage.mockResolvedValue(
      answerPeriodTotal(ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD)
    )

    await matchIsAlgoliaSearchCapped()

    expect(sendEmailInBackground).not.toHaveBeenCalled()
  })
})
