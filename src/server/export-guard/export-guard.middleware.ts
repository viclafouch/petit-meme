import { createMiddleware } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { AppError } from '~/constants/error'
import { EXPORT_BOT_ALLOWLIST } from '~/constants/export-guard'
import { HTTP_STATUS } from '~/constants/http'
import { ActivityEventType } from '~/db/generated/prisma/enums'
import { extractClientAgent } from '~/helpers/client-agent'
import { truncateToUtcDay } from '~/helpers/date'
import { matchIsExportBotRefused } from '~/helpers/export-bot'
import { EXPORT_RATE_KEYS } from '~/helpers/export-rate'
import { extractClientCountry, extractClientIp } from '~/helpers/request'
import { logger } from '~/lib/logger'
import { captureException, wrapMiddlewareWithSentry } from '~/lib/sentry'
import { recordActivityEvent } from '~/server/activity/activity.server'
import { findCachedSession } from '~/server/auth/auth.server'
import { alertCreatorOfUnusualDay } from '~/server/export-guard/export-alert.server'
import { consumeExportRate } from '~/server/export-guard/export-rate.server'
import { throwWithStatus } from '~/server/http/http.server'
import { fetchBotVerdict } from '~/server/platforms/botid.server'

const exportGuardLogger = logger.child({ module: 'export-guard' })

const NOT_SENT = 'none'

type Session = NonNullable<Awaited<ReturnType<typeof findCachedSession>>>

const buildRequestSignals = (headers: Headers) => {
  const userAgent = headers.get('user-agent')
  const { agent, browser } = extractClientAgent(userAgent)

  return {
    ip: extractClientIp(headers),
    country: extractClientCountry(headers) ?? NOT_SENT,
    userAgent: userAgent ?? NOT_SENT,
    agent: agent ?? NOT_SENT,
    browser: browser ?? NOT_SENT,
    clientHintBrands: headers.get('sec-ch-ua') ?? NOT_SENT,
    clientHintPlatform: headers.get('sec-ch-ua-platform') ?? NOT_SENT,
    clientHintMobile: headers.get('sec-ch-ua-mobile') ?? NOT_SENT,
    acceptLanguage: headers.get('accept-language') ?? NOT_SENT,
    referer: headers.get('referer') ?? NOT_SENT,
    fetchSite: headers.get('sec-fetch-site') ?? NOT_SENT,
    ja4Digest: headers.get('x-vercel-ja4-digest') ?? NOT_SENT
  }
}

type ExportRateDecision = Awaited<ReturnType<typeof consumeExportRate>>

const buildRateFigures = (decision: ExportRateDecision) => {
  if (!('entry' in decision)) {
    return { rateSource: 'memory' }
  }

  return {
    rateSource: 'database',
    rateWindowsLeft: decision.entry.windowsLeft.join('/'),
    rateDayCount: decision.entry.dayCount,
    rateStrikes: decision.entry.strikes
  }
}

type BotVerdict = Awaited<ReturnType<typeof fetchBotVerdict>>

const buildBotFigures = (verdict: BotVerdict) => {
  return {
    botIsBot: String(verdict.isBot),
    botIsHuman: String(verdict.isHuman),
    botIsVerified: String(verdict.isVerifiedBot),
    botIsBypassed: String(verdict.isBypassed),
    botName: verdict.verifiedBotName ?? NOT_SENT,
    botCategory: verdict.verifiedBotCategory ?? NOT_SENT
  }
}

type ReportBlockedExportParams = {
  reason: 'rate' | 'bot'
  session: Session | null
  headers: Headers
  signals: ReturnType<typeof buildRequestSignals>
  dedupKey?: string
}

const reportBlockedExport = ({
  reason,
  session,
  headers,
  signals,
  dedupKey
}: ReportBlockedExportParams) => {
  captureException(new Error(`Export blocked: ${reason}`), {
    level: 'warning',
    tags: {
      feature: 'scraping-detection',
      exportBlockedReason: reason,
      agent: signals.agent,
      browser: signals.browser,
      country: signals.country
    },
    extra: signals
  })
  recordActivityEvent({
    type: ActivityEventType.EXPORT_BLOCKED,
    actor: session?.user,
    headers,
    dedupKey,
    metadata: { reason }
  })
}

const refuseWithoutReason = () => {
  return throwWithStatus(
    HTTP_STATUS.FORBIDDEN,
    new AppError('export_refused', { code: 'EXPORT_REFUSED' })
  )
}

export const exportGuardMiddleware = wrapMiddlewareWithSentry(
  'exportGuardMiddleware',
  createMiddleware({ type: 'function' }).server(async ({ next }) => {
    const { headers } = getRequest()
    const session = await findCachedSession(headers)
    const requester = session
      ? EXPORT_RATE_KEYS.account(session.user.id)
      : EXPORT_RATE_KEYS.visitor(extractClientIp(headers))
    const rateDecision = await consumeExportRate(requester)
    const rateSignals = {
      ...buildRequestSignals(headers),
      requester,
      ...buildRateFigures(rateDecision)
    }

    if (!rateDecision.isAllowed) {
      exportGuardLogger.warn(
        { ...rateSignals, outcome: 'too_fast' },
        'Export refused: too fast'
      )

      if (rateDecision.isNewlyBlocked) {
        reportBlockedExport({
          reason: 'rate',
          session,
          headers,
          signals: rateSignals
        })
      }

      return refuseWithoutReason()
    }

    const verdict = await fetchBotVerdict()
    const exportSignals = { ...rateSignals, ...buildBotFigures(verdict) }

    if (
      matchIsExportBotRefused({
        verdict,
        allowedBotNames: EXPORT_BOT_ALLOWLIST
      })
    ) {
      exportGuardLogger.warn(
        { ...exportSignals, outcome: 'bot_refused' },
        'Export refused: bot'
      )
      reportBlockedExport({
        reason: 'bot',
        session,
        headers,
        signals: exportSignals,
        dedupKey: `EXPORT_BLOCKED:bot:${requester}:${truncateToUtcDay(new Date()).toISOString()}`
      })
      return refuseWithoutReason()
    }

    exportGuardLogger.info(
      { ...exportSignals, outcome: 'allowed' },
      'Export allowed'
    )

    if (rateDecision.isUnusualDay) {
      alertCreatorOfUnusualDay({
        user: session?.user,
        ip: extractClientIp(headers),
        requester,
        dayStartedAt: rateDecision.entry.dayStartedAt,
        dayCount: rateDecision.entry.dayCount
      })
    }

    return next({ context: { session } })
  })
)
