import { z } from 'zod'
import * as Sentry from '@sentry/tanstackstart-react'
import {
  ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD,
  ALGOLIA_SEARCH_REQUESTS_WARNING_SHARE_OF_CAP
} from '~/constants/algolia'
import { ONE_HOUR_IN_SECONDS } from '~/constants/time'
import { AlgoliaUsageEmail } from '~/emails/algolia-usage-email'
import {
  type AlgoliaUsageNotice,
  formatAlgoliaUsageSubject
} from '~/emails/algolia-usage-notice'
import { CONTACT_EMAIL } from '~/emails/constants'
import { matchIsProductionDeployment } from '~/env/server.server'
import { truncateToUtcDay } from '~/helpers/date'
import { algoliaLogger } from '~/lib/logger'
import { createAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import {
  estimateSearchRequestsCostUsd,
  fetchDailySearchRequests,
  resolveBillingPeriodStart,
  resolveNextBillingPeriodStart,
  sumSearchRequestsWithin
} from '~/server/platforms/algolia-usage.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'

const WARNING_SEARCH_REQUESTS =
  ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD *
  ALGOLIA_SEARCH_REQUESTS_WARNING_SHARE_OF_CAP

const notifyCreatorOnce = (
  notice: AlgoliaUsageNotice,
  idempotencyKey: string
) => {
  if (!matchIsProductionDeployment()) {
    return
  }

  sendEmailInBackground({
    to: CONTACT_EMAIL,
    subject: formatAlgoliaUsageSubject(notice.kind),
    react: AlgoliaUsageEmail({ notice }),
    logMessage: `Sending the Algolia usage email: ${notice.kind}`,
    idempotencyKey
  })
}

const readPeriodSearchRequests = async (now: Date) => {
  const periodStart = resolveBillingPeriodStart(now)
  const nextPeriodStart = resolveNextBillingPeriodStart(now)
  const dailySearchRequests = await fetchDailySearchRequests({
    start: periodStart,
    end: now
  })

  return {
    periodStart,
    nextPeriodStart,
    searchRequests: sumSearchRequestsWithin(dailySearchRequests, {
      start: periodStart,
      end: nextPeriodStart
    })
  }
}

const checkSearchCapFailingOpen = async () => {
  const now = new Date()

  try {
    const { periodStart, nextPeriodStart, searchRequests } =
      await readPeriodSearchRequests(now)
    const isCapped =
      searchRequests >= ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD
    const periodUsage = {
      searchRequests,
      cap: ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD,
      estimatedCostUsd: estimateSearchRequestsCostUsd(searchRequests),
      capCostUsd: estimateSearchRequestsCostUsd(
        ALGOLIA_SEARCH_REQUESTS_CAP_PER_BILLING_PERIOD
      ),
      periodStart,
      nextPeriodStart
    }
    const periodKey = periodStart.toISOString()

    if (isCapped) {
      algoliaLogger.warn(
        { searchRequests },
        'Algolia search cap reached, the library runs on Postgres'
      )
      Sentry.captureMessage('Algolia search cap reached', 'warning')
      notifyCreatorOnce(
        { kind: 'capped', ...periodUsage },
        `algolia-search-cap/capped/${periodKey}`
      )
    } else if (searchRequests >= WARNING_SEARCH_REQUESTS) {
      notifyCreatorOnce(
        { kind: 'warning', ...periodUsage },
        `algolia-search-cap/warning/${periodKey}`
      )
    }

    return isCapped
  } catch (error) {
    algoliaLogger.error({ error }, 'Algolia usage check failed')
    Sentry.captureException(error)
    notifyCreatorOnce(
      { kind: 'check-failed' },
      `algolia-search-cap/check-failed/${truncateToUtcDay(now).toISOString()}`
    )

    return false
  }
}

const readSearchCapCheckedHourly = createAlgoliaCache({
  schema: z.boolean(),
  fetchFresh: checkSearchCapFailingOpen,
  ttl: ONE_HOUR_IN_SECONDS
})

export const matchIsAlgoliaSearchCapped = () => {
  return readSearchCapCheckedHourly({ key: 'search-cap', params: undefined })
}
