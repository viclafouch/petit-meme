import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { prismaClient } from '~/db/client.server'
import { captureWithFeature } from '~/lib/sentry'
import {
  type ForgetfulResend,
  stubForgetfulResend,
  stubSentEmailTable
} from '~/server/platforms/__tests__/resend.fakes'
import {
  sendEmail,
  sendEmailInBackground
} from '~/server/platforms/resend.server'

vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

const resend: ForgetfulResend = {
  deliveredEmails: [],
  respondLikeResend: vi.fn<typeof fetch>()
}

const answerOnceWithResendError = (name: string, status: number) => {
  resend.respondLikeResend.mockResolvedValueOnce(
    Response.json(
      { name, message: 'Fake Resend error', statusCode: status },
      { status }
    )
  )
}

const sendWelcomeEmail = () => {
  return sendEmail({
    to: 'alan@example.com',
    subject: 'Welcome',
    react: createElement('div'),
    idempotencyKey: 'welcome/user-id'
  })
}

const sendPasswordChangedEmail = () => {
  return sendEmail({
    to: 'alan@example.com',
    subject: 'Password changed',
    react: createElement('div')
  })
}

describe('resend', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(captureWithFeature).mockClear()
    stubSentEmailTable()
    Object.assign(resend, stubForgetfulResend())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  describe('sendEmail', () => {
    it('should send the idempotency key to Resend', async () => {
      await sendWelcomeEmail()

      expect(resend.deliveredEmails).toMatchObject([
        { idempotencyKey: 'welcome/user-id' }
      ])
    })

    it('should send no idempotency key when the caller gives none', async () => {
      await sendPasswordChangedEmail()

      expect(resend.deliveredEmails).toMatchObject([{ idempotencyKey: null }])
    })

    it.each(['invalid_idempotent_request', 'concurrent_idempotent_requests'])(
      'should count a %s answer as an email already sent',
      async (name) => {
        answerOnceWithResendError(name, HTTP_STATUS.CONFLICT)

        const isSent = await sendWelcomeEmail()

        expect(isSent).toBe(true)
        expect(captureWithFeature).not.toHaveBeenCalled()
      }
    )
  })

  describe('sending the same email twice', () => {
    it('should send it once, even after Resend forgot the idempotency key', async () => {
      const isSentFirst = await sendWelcomeEmail()
      const isSentAgain = await sendWelcomeEmail()

      expect(isSentFirst).toBe(true)
      expect(isSentAgain).toBe(true)
      expect(resend.deliveredEmails).toHaveLength(1)
    })

    it('should send it again when the first send failed', async () => {
      answerOnceWithResendError(
        'application_error',
        HTTP_STATUS.INTERNAL_SERVER_ERROR
      )

      const isSentFirst = await sendWelcomeEmail()
      const isSentAgain = await sendWelcomeEmail()

      expect(isSentFirst).toBe(false)
      expect(isSentAgain).toBe(true)
      expect(resend.deliveredEmails).toHaveLength(1)
    })

    it('should leave the key free when Resend answers that another send is still running', async () => {
      answerOnceWithResendError(
        'concurrent_idempotent_requests',
        HTTP_STATUS.CONFLICT
      )

      await sendWelcomeEmail()
      await sendWelcomeEmail()

      expect(resend.deliveredEmails).toHaveLength(1)
      expect(resend.respondLikeResend).toHaveBeenCalledTimes(2)
    })

    it('should still send the email when the database cannot say whether it went out', async () => {
      vi.spyOn(prismaClient.sentEmail, 'findUnique').mockRejectedValue(
        new Error('Database unreachable')
      )

      const isSent = await sendWelcomeEmail()

      expect(isSent).toBe(true)
      expect(resend.deliveredEmails).toHaveLength(1)
    })

    it('should send an email without an idempotency key every time', async () => {
      await sendPasswordChangedEmail()
      await sendPasswordChangedEmail()

      expect(resend.deliveredEmails).toHaveLength(2)
    })
  })

  describe('sendEmailInBackground', () => {
    it('should send the idempotency key to Resend', async () => {
      sendEmailInBackground({
        to: 'alan@example.com',
        subject: 'Subscription confirmed',
        react: createElement('div'),
        logMessage: 'Sending subscription confirmed email to',
        idempotencyKey: 'subscription-confirmed/sub_test'
      })

      await vi.waitFor(() => {
        expect(resend.deliveredEmails).toMatchObject([
          { idempotencyKey: 'subscription-confirmed/sub_test' }
        ])
      })
    })
  })
})
