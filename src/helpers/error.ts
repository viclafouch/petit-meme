import { AppError, type AppErrorCode, getAppErrorCode } from '~/constants/error'
import { HOUR, MINUTE } from '~/constants/time'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'

const formatRetryDelay = (retryAt: Date) => {
  const delayMs = Math.max(retryAt.getTime() - Date.now(), MINUTE)
  const relativeTime = new Intl.RelativeTimeFormat(getLocale(), {
    numeric: 'auto'
  })

  return delayMs < HOUR
    ? relativeTime.format(Math.ceil(delayMs / MINUTE), 'minute')
    : relativeTime.format(Math.ceil(delayMs / HOUR), 'hour')
}

const buildExportBudgetMessage = (
  error: AppError,
  toMessage: (inputs: { delay: string }) => string
) => {
  return error.retryAt === undefined
    ? m.error_rate_limited()
    : toMessage({ delay: formatRetryDelay(error.retryAt) })
}

const APP_ERROR_MESSAGES = {
  PREMIUM_REQUIRED: () => {
    return m.error_premium_required()
  },
  UNAUTHORIZED: () => {
    return m.error_unauthorized()
  },
  BANNED_USER: () => {
    return m.auth_error_banned_user()
  },
  RATE_LIMITED: () => {
    return m.error_rate_limited()
  },
  PROPOSAL_LIMIT_REACHED: () => {
    return m.submit_error_limit_reached()
  },
  DUPLICATE_URL: () => {
    return m.submit_error_duplicate_url()
  },
  TWEET_NO_VIDEO: () => {
    return m.submit_error_tweet_no_video()
  },
  TWEET_VERIFICATION_FAILED: () => {
    return m.submit_error_tweet_verification_failed()
  },
  AI_SEARCH_QUOTA_EXCEEDED: () => {
    return m.ai_search_upsell_title()
  },
  AI_SEARCH_UNAVAILABLE: () => {
    return m.ai_search_error_unavailable()
  },
  EMAIL_VERIFICATION_REFUSED: () => {
    return m.auth_error_unknown()
  },
  EXPORT_BUDGET_SPENT: (error) => {
    return buildExportBudgetMessage(error, m.error_export_budget_spent)
  },
  EXPORT_SIGN_IN_REQUIRED: (error) => {
    return buildExportBudgetMessage(error, m.error_export_sign_in_required)
  },
  EXPORT_UNVERIFIED: () => {
    return m.error_export_unverified()
  }
} as const satisfies Record<AppErrorCode, (error: AppError) => string>

export const getErrorMessage = (error: unknown) => {
  if (error instanceof AppError) {
    return APP_ERROR_MESSAGES[error.code](error)
  }

  if (error instanceof Error && error.message !== '') {
    return error.message
  }

  return m.error_title()
}

export const matchIsRateLimitError = (error: unknown) => {
  return getAppErrorCode(error) === 'RATE_LIMITED'
}

export const toErrorText = (error: unknown) => {
  return error instanceof Error ? error.message : String(error)
}
