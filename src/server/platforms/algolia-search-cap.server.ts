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
import { fetchSearchUsage } from '~/server/platforms/algolia-usage.server'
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

const checkSearchCapFailingOpen = async () => {
  const now = new Date()

  try {
    const { period } = await fetchSearchUsage({ now })
    const isCapped = period.searchRequests >= period.cap
    const periodKey = period.periodStart.toISOString()

    if (isCapped) {
      algoliaLogger.warn(
        { searchRequests: period.searchRequests },
        'Algolia search cap reached, the library runs on Postgres'
      )
      Sentry.captureMessage('Algolia search cap reached', 'warning')
      notifyCreatorOnce(
        { kind: 'capped', ...period },
        `algolia-search-cap/capped/${periodKey}`
      )
    } else if (period.searchRequests >= WARNING_SEARCH_REQUESTS) {
      notifyCreatorOnce(
        { kind: 'warning', ...period },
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
