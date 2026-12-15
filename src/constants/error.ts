export type AppErrorCode =
  | 'PREMIUM_REQUIRED'
  | 'UNAUTHORIZED'
  | 'BANNED_USER'
  | 'RATE_LIMITED'
  | 'PROPOSAL_LIMIT_REACHED'
  | 'DUPLICATE_URL'
  | 'TWEET_NO_VIDEO'
  | 'TWEET_VERIFICATION_FAILED'
  | 'AI_SEARCH_QUOTA_EXCEEDED'
  | 'AI_SEARCH_UNAVAILABLE'
  | 'EMAIL_VERIFICATION_REFUSED'
  | 'EXPORT_BUDGET_SPENT'
  | 'EXPORT_SIGN_IN_REQUIRED'
  | 'EXPORT_UNVERIFIED'

type AppErrorOptions = {
  code: AppErrorCode
  retryAt?: Date
}

export class AppError extends Error {
  code: AppErrorCode
  retryAt: Date | undefined

  constructor(message: string, options: AppErrorOptions) {
    super(message)

    Object.setPrototypeOf(this, new.target.prototype)

    this.name = 'AppError'
    this.code = options.code
    this.retryAt = options.retryAt
  }
}

export const getAppErrorCode = (error: unknown) => {
  return error instanceof AppError ? error.code : undefined
}
