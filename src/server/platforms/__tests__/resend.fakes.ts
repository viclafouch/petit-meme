import { vi } from 'vitest'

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
      return typeof body === 'object' && body !== null && field in body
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
