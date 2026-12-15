import { createMiddleware } from '@tanstack/react-start'
import { getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { AppError } from '~/constants/error'
import {
  EXPORT_BOT_ALLOWLIST,
  EXPORT_BUDGET_RULES,
  type ExportBudgetRuleName
} from '~/constants/export-budget'
import { HTTP_STATUS } from '~/constants/http'
import { SECOND } from '~/constants/time'
import type { Prisma } from '~/db/generated/prisma/client'
import { ActivityEventType } from '~/db/generated/prisma/enums'
import { extractClientAgent } from '~/helpers/client-agent'
import { truncateToUtcDay } from '~/helpers/date'
import { matchIsExportBotRefused } from '~/helpers/export-bot'
import { EXPORT_BUDGET_KEYS } from '~/helpers/export-budget'
import { extractClientCountry, extractClientIp } from '~/helpers/request'
import { logger } from '~/lib/logger'
import { captureException, wrapMiddlewareWithSentry } from '~/lib/sentry'
import { recordActivityEvent } from '~/server/activity/activity.server'
import { findCachedSession } from '~/server/auth/auth.server'
import {
  type ConsumeExportBudgetParams,
  consumeExportBudget
} from '~/server/export-budget/export-budget.server'
import { throwWithStatus } from '~/server/http/http.server'
import { fetchBotVerdict } from '~/server/platforms/botid.server'
import { matchIsUserPremium } from '~/server/subscription/subscription.server'

const exportGuardLogger = logger.child({ module: 'export-guard' })

const NOT_SENT = 'none'

type Session = NonNullable<Awaited<ReturnType<typeof findCachedSession>>>

type NamedRequesterBudget = ConsumeExportBudgetParams & {
  ruleName: ExportBudgetRuleName
}

type BuildRequesterBudgetParams = {
  session: Session | null
  isPremium: boolean
  headers: Headers
}

const buildRequesterBudget = ({
  session,
  isPremium,
  headers
}: BuildRequesterBudgetParams): NamedRequesterBudget => {
  if (!session) {
    return {
      key: EXPORT_BUDGET_KEYS.visitor(extractClientIp(headers)),
      ruleName: 'visitor',
      rule: EXPORT_BUDGET_RULES.visitor
    }
  }

  const ruleName = isPremium ? 'premium' : 'user'

  return {
    key: EXPORT_BUDGET_KEYS.account(session.user.id),
    ruleName,
    rule: EXPORT_BUDGET_RULES[ruleName]
  }
}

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

type ExportBudgetDecision = Awaited<ReturnType<typeof consumeExportBudget>>

const buildBudgetFigures = (decision: ExportBudgetDecision) => {
  if (!('entry' in decision)) {
    return { budgetSource: 'memory' }
  }

  return {
    budgetSource: 'database',
    budgetCount: decision.entry.count,
    budgetBurstCount: decision.entry.burstCount,
    budgetStrikes: decision.entry.strikes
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

type RefuseSpentBudgetParams = {
  retryAfterMs: number
  isSignedIn: boolean
}

const refuseSpentBudget = ({
  retryAfterMs,
  isSignedIn
}: RefuseSpentBudgetParams) => {
  setResponseHeader('Retry-After', String(Math.ceil(retryAfterMs / SECOND)))
  throwWithStatus(
    HTTP_STATUS.TOO_MANY_REQUESTS,
    new AppError('export_budget_spent', {
      code: isSignedIn ? 'EXPORT_BUDGET_SPENT' : 'EXPORT_SIGN_IN_REQUIRED',
      retryAt: new Date(Date.now() + retryAfterMs)
    })
  )
}

type ReportBlockedExportParams = {
  reason: 'budget' | 'bot'
  session: Session | null
  headers: Headers
  signals: ReturnType<typeof buildRequestSignals> & Prisma.InputJsonObject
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
    metadata: { reason, ...signals }
  })
}

export const exportGuardMiddleware = wrapMiddlewareWithSentry(
  'exportGuardMiddleware',
  createMiddleware({ type: 'function' }).server(async ({ next }) => {
    const { headers } = getRequest()
    const session = await findCachedSession(headers)
    const isPremium = session ? await matchIsUserPremium(session.user) : false
    const budget = buildRequesterBudget({ session, isPremium, headers })
    const requestSignals = {
      ...buildRequestSignals(headers),
      requester: budget.key,
      ruleName: budget.ruleName
    }

    const budgetDecision = await consumeExportBudget(budget)
    const budgetSignals = {
      ...requestSignals,
      ...buildBudgetFigures(budgetDecision)
    }

    if (!budgetDecision.isAllowed) {
      exportGuardLogger.warn(
        {
          ...budgetSignals,
          outcome: 'budget_spent',
          retryAfterMs: budgetDecision.retryAfterMs
        },
        'Export refused: budget spent'
      )

      if (budgetDecision.isNewlyBlocked) {
        reportBlockedExport({
          reason: 'budget',
          session,
          headers,
          signals: budgetSignals
        })
      }

      refuseSpentBudget({
        retryAfterMs: budgetDecision.retryAfterMs,
        isSignedIn: session !== null
      })
    }

    const verdict = await fetchBotVerdict()
    const exportSignals = { ...budgetSignals, ...buildBotFigures(verdict) }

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
        dedupKey: `EXPORT_BLOCKED:bot:${budget.key}:${truncateToUtcDay(new Date()).toISOString()}`
      })
      throwWithStatus(
        HTTP_STATUS.FORBIDDEN,
        new AppError('export_unverified', { code: 'EXPORT_UNVERIFIED' })
      )
    }

    exportGuardLogger.info(
      { ...exportSignals, outcome: 'allowed' },
      'Export allowed'
    )

    return next({ context: { session, isPremium } })
  })
)
