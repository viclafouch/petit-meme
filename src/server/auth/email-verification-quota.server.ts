import { and, or } from '@prisma/orm-postgres/orm-client'
import { createServerOnlyFn } from '@tanstack/react-start'
import { RATE_LIMIT_VERIFICATION_EMAIL } from '~/constants/rate-limit'
import { db } from '~/db/client.server'
import { authLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'

const claimSendInOpenWindow = async (userId: string, windowCutoff: Date) => {
  const claimedCount = await db.orm.public.User.where({ id: userId })
    .where((user) => {
      return and(
        user.verificationEmailWindowStart.gt(windowCutoff),
        user.verificationEmailCount.lt(
          RATE_LIMIT_VERIFICATION_EMAIL.maxRequests
        )
      )
    })
    .updateAndCount((user, { fns }) => {
      return { verificationEmailCount: fns.add(user.verificationEmailCount, 1) }
    })

  return claimedCount > 0
}

const claimSendInNewWindow = async (userId: string, windowCutoff: Date) => {
  const claimedCount = await db.orm.public.User.where({ id: userId })
    .where((user) => {
      return or(
        user.verificationEmailWindowStart.isNull(),
        user.verificationEmailWindowStart.lte(windowCutoff)
      )
    })
    .updateAndCount({
      verificationEmailCount: 1,
      verificationEmailWindowStart: new Date()
    })

  return claimedCount > 0
}

export const claimEmailVerificationSend = createServerOnlyFn(
  async (userId: string) => {
    const windowCutoff = new Date(
      Date.now() - RATE_LIMIT_VERIFICATION_EMAIL.windowMs
    )

    try {
      const isClaimed =
        (await claimSendInOpenWindow(userId, windowCutoff)) ||
        (await claimSendInNewWindow(userId, windowCutoff))

      if (!isClaimed) {
        authLogger.warn({ userId }, 'Verification email limit reached')
      }

      return isClaimed
    } catch (error) {
      captureWithFeature(error, 'verification-email-quota')

      return true
    }
  }
)
