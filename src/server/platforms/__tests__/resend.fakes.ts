import { vi } from 'vitest'
import { resolveLikePrisma } from '~/db/__tests__/prisma.fakes'
import { prismaClient } from '~/db/client.server'

export type FakeResendEmail = {
  to: string
  subject: string
  idempotencyKey: string | null
}

export const stubForgetfulResend = () => {
  const deliveredEmails: FakeResendEmail[] = []

  const respondLikeResend = vi.fn<typeof fetch>(async (_input, init) => {
    const body: unknown =
      typeof init?.body === 'string' ? JSON.parse(init.body) : null
    const readField = (field: string) => {
      return typeof body === 'object' &&
        body !== null &&
        Object.hasOwn(body, field)
        ? String(Reflect.get(body, field))
        : ''
    }

    deliveredEmails.push({
      to: readField('to'),
      subject: readField('subject'),
      idempotencyKey: new Headers(init?.headers).get('Idempotency-Key')
    })

    return Response.json({ id: `email-${deliveredEmails.length}` })
  })

  vi.stubEnv('RESEND_API_KEY', 're_test')
  vi.stubGlobal('fetch', respondLikeResend)

  return { deliveredEmails, respondLikeResend }
}

export type ForgetfulResend = ReturnType<typeof stubForgetfulResend>

export const stubSentEmailTable = () => {
  const sentEmailKeys = new Set<string>()

  vi.spyOn(prismaClient.sentEmail, 'findUnique').mockImplementation(
    ({ where }) => {
      const { idempotencyKey } = where

      return resolveLikePrisma(
        idempotencyKey !== undefined && sentEmailKeys.has(idempotencyKey)
          ? { idempotencyKey, sentAt: new Date() }
          : null
      )
    }
  )
  vi.spyOn(prismaClient.sentEmail, 'createMany').mockImplementation((args) => {
    const data = args?.data ?? []
    const rows = Array.isArray(data) ? data : [data]
    const newRows = rows.filter(({ idempotencyKey }) => {
      return !sentEmailKeys.has(idempotencyKey)
    })

    for (const { idempotencyKey } of newRows) {
      sentEmailKeys.add(idempotencyKey)
    }

    return resolveLikePrisma({ count: newRows.length })
  })

  return { sentEmailKeys }
}
