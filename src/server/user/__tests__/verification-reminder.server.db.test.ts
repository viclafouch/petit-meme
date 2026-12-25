import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthProviderId } from '~/constants/auth'
import { HTTP_STATUS } from '~/constants/http'
import {
  DAY,
  DAYS_PER_WEEK,
  FIVE_MINUTES_MS,
  HOUR,
  MINUTE
} from '~/constants/time'
import { db } from '~/db/client.server'
import { stubForgetfulResend } from '~/server/platforms/__tests__/resend.fakes'
import { FRENCH_USER } from '~/server/user/__tests__/user.fakes'
import { runVerificationReminders } from '~/server/user/verification-reminder.server'

const FIRST_RUN = new Date('2026-11-12T08:00:00Z')
const SECOND_RUN = new Date(FIRST_RUN.getTime() + DAY)
const THIRD_RUN = new Date(SECOND_RUN.getTime() + DAY)
const SIGN_UP_DAY = new Date('2026-11-10T00:00:00Z')

const HOURLY_SIGN_UPS = Array.from({ length: DAY / HOUR }, (_, hour) => {
  return new Date(SIGN_UP_DAY.getTime() + hour * HOUR)
})

const SIGN_UPS_BETWEEN_TWO_RUNS = Array.from({ length: 30 }, (_, minute) => {
  return new Date(Date.parse('2026-11-10T19:45:00Z') + minute * MINUTE)
})

const storeUnverifiedUsers = async (
  signUpDates: Date[],
  providerIds: AuthProviderId[] = ['credential']
) => {
  const users = signUpDates.map((createdAt) => {
    const id = `signed-up-${createdAt.toISOString()}`

    return {
      ...FRENCH_USER,
      id,
      email: `${id}@example.test`,
      emailVerified: false,
      createdAt
    }
  })
  const accounts = users.flatMap(({ id: userId, createdAt }) => {
    return providerIds.map((providerId) => {
      return {
        id: `${providerId}-${userId}`,
        accountId: userId,
        providerId,
        userId,
        createdAt,
        updatedAt: createdAt
      }
    })
  })

  await db.orm.public.User.createAndCount(users)
  await db.orm.public.Account.createAndCount(accounts)

  return users.map(({ email }) => {
    return email
  })
}

const runEach = async ([runDate, ...rest]: Date[]): Promise<void> => {
  if (!runDate) {
    return
  }

  await runVerificationReminders(runDate)
  await runEach(rest)
}

const startReminderTest = () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'verification-reminder-secret-0001')

  const { deliveredEmails, respondLikeResend } = stubForgetfulResend()

  return {
    respondLikeResend,
    readRecipients: () => {
      return deliveredEmails
        .map(({ to }) => {
          return to
        })
        .toSorted()
    }
  }
}

describe('runVerificationReminders', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('should remind a User once, whatever the hour they signed up', async () => {
    const { readRecipients } = startReminderTest()
    const emails = await storeUnverifiedUsers(HOURLY_SIGN_UPS)

    await runEach([FIRST_RUN, SECOND_RUN, THIRD_RUN])

    expect(readRecipients()).toStrictEqual(emails)
  })

  it('should remind every User once when a run starts a few minutes early or late', async () => {
    const { readRecipients } = startReminderTest()
    const emails = await storeUnverifiedUsers(SIGN_UPS_BETWEEN_TWO_RUNS)

    await runEach([
      new Date(FIRST_RUN.getTime() - FIVE_MINUTES_MS),
      new Date(SECOND_RUN.getTime() + FIVE_MINUTES_MS)
    ])

    expect(readRecipients()).toStrictEqual(emails)
  })

  it.each([
    { missedRun: 'first', runDates: [SECOND_RUN, THIRD_RUN] },
    { missedRun: 'second', runDates: [FIRST_RUN, THIRD_RUN] }
  ])(
    'should still remind every User once when the $missedRun run is missed',
    async ({ runDates }) => {
      const { readRecipients } = startReminderTest()
      const emails = await storeUnverifiedUsers(HOURLY_SIGN_UPS)

      await runEach(runDates)

      expect(readRecipients()).toStrictEqual(emails)
    }
  )

  it('should try again the next day when Resend refuses the email', async () => {
    const { readRecipients, respondLikeResend } = startReminderTest()
    const emails = await storeUnverifiedUsers([SIGN_UP_DAY])
    respondLikeResend.mockResolvedValueOnce(
      Response.json(
        { name: 'application_error', message: 'Fake Resend outage' },
        { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
      )
    )

    await runEach([FIRST_RUN, SECOND_RUN])

    expect(readRecipients()).toStrictEqual(emails)
  })

  it.each<{ providerIds: AuthProviderId[] }>([
    { providerIds: ['twitter'] },
    { providerIds: ['discord'] },
    { providerIds: ['credential', 'twitter'] }
  ])(
    'should leave out a User the cleanup keeps, signed up with $providerIds',
    async ({ providerIds }) => {
      const { readRecipients } = startReminderTest()
      await storeUnverifiedUsers(HOURLY_SIGN_UPS, providerIds)

      await runEach([FIRST_RUN, SECOND_RUN, THIRD_RUN])

      expect(readRecipients()).toStrictEqual([])
    }
  )

  it('should leave out a User who signed up a day ago or a week ago', async () => {
    const { readRecipients } = startReminderTest()
    await storeUnverifiedUsers([
      new Date(FIRST_RUN.getTime() - DAY),
      new Date(FIRST_RUN.getTime() - DAYS_PER_WEEK * DAY)
    ])

    await runEach([FIRST_RUN])

    expect(readRecipients()).toStrictEqual([])
  })
})
