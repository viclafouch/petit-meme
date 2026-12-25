import { and, not } from '@prisma/orm-postgres/orm-client'
import { PLACEHOLDER_EMAIL_DOMAIN } from '~/constants/auth'
import { DAY, HOUR, ONE_DAY_IN_SECONDS } from '~/constants/time'
import { db } from '~/db/client.server'
import type { UserLocale } from '~/db/enums'
import { toLikeText } from '~/db/like-pattern.server'
import { emailSubjects } from '~/emails/subjects'
import { VerificationReminderEmail } from '~/emails/verification-reminder-email'
import { serverEnv } from '~/env/server.server'
import { cronLogger } from '~/lib/logger'
import { buildUrl } from '~/lib/seo/url'
import { createEmailVerificationPath } from '~/server/auth/email-verification.server'
import { sendEmail } from '~/server/platforms/resend.server'
import { unconfirmedSignUpFilter } from '~/server/user/user.server'

const log = cronLogger.child({ job: 'verification-reminder' })

const REMINDER_AFTER_HOURS = 36
const DAILY_RUNS_PER_USER = 2
const REMINDER_MIN_AGE_MS = REMINDER_AFTER_HOURS * HOUR
const REMINDER_MAX_AGE_MS = REMINDER_MIN_AGE_MS + DAILY_RUNS_PER_USER * DAY
const TOKEN_EXPIRY_IN_SECONDS = ONE_DAY_IN_SECONDS

type UnverifiedUser = {
  id: string
  email: string
  locale: UserLocale
}

const sendReminderToUser = async (user: UnverifiedUser) => {
  const verificationPath = await createEmailVerificationPath({
    email: user.email,
    secret: serverEnv.BETTER_AUTH_SECRET,
    expiresInSeconds: TOKEN_EXPIRY_IN_SECONDS,
    locale: user.locale
  })
  const verificationUrl = buildUrl(verificationPath)
  const isSent = await sendEmail({
    to: user.email,
    subject: emailSubjects[user.locale].verificationReminder,
    react: VerificationReminderEmail({
      verificationUrl,
      locale: user.locale
    }),
    idempotencyKey: `verification-reminder/${user.id}`
  })

  if (!isSent) {
    log.error({ email: user.email }, 'Failed to send reminder')

    return false
  }

  await db.orm.public.User.where({ id: user.id }).updateAndCount({
    verificationReminderSent: true
  })

  log.info({ email: user.email }, 'Sent reminder')

  return true
}

const trySendReminderToUser = async (user: UnverifiedUser) => {
  try {
    return await sendReminderToUser(user)
  } catch (error) {
    log.error({ error, email: user.email }, 'Error processing user')

    return false
  }
}

const sendRemindersOneByOne = async (
  users: UnverifiedUser[]
): Promise<number> => {
  const [user, ...rest] = users

  if (!user) {
    return 0
  }

  const isSent = await trySendReminderToUser(user)
  const restSentCount = await sendRemindersOneByOne(rest)

  return isSent ? restSentCount + 1 : restSentCount
}

export const runVerificationReminders = async (now: Date) => {
  const oldestCreatedAt = new Date(now.getTime() - REMINDER_MAX_AGE_MS)
  const newestCreatedAt = new Date(now.getTime() - REMINDER_MIN_AGE_MS)

  const users = await db.orm.public.User.where({
    verificationReminderSent: false
  })
    .where(unconfirmedSignUpFilter)
    .where(({ createdAt, email }) => {
      return and(
        not(email.like(`%${toLikeText(`.${PLACEHOLDER_EMAIL_DOMAIN}`)}`)),
        createdAt.gte(oldestCreatedAt),
        createdAt.lte(newestCreatedAt)
      )
    })
    .select('id', 'email', 'locale')
    .all()

  if (users.length === 0) {
    log.info('No users to remind')

    return { sentCount: 0, errorCount: 0 }
  }

  const sentCount = await sendRemindersOneByOne(users)
  const errorCount = users.length - sentCount

  log.info({ sentCount, errorCount }, 'Completed')

  return { sentCount, errorCount }
}
