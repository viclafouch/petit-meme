import { http, HttpResponse } from 'msw/http'
import type {
  CreateEmailResponseSuccess,
  EmailApiOptions,
  ErrorResponse
} from 'resend'
import { z } from 'zod'
import { HTTP_STATUS } from '~/constants/http'
import { E2E_ENV } from '../env'
import type { Emulator } from './emulator'

const RECIPIENTS_SCHEMA = z.union([z.email(), z.array(z.email()).min(1)])

const SEND_EMAIL_SCHEMA = z
  .object({
    from: z.string().min(1),
    to: RECIPIENTS_SCHEMA,
    subject: z.string().min(1),
    html: z.string().optional(),
    text: z.string().optional()
  })
  .strict() satisfies z.ZodType<EmailApiOptions>

const answerError = (error: ErrorResponse) => {
  return HttpResponse.json(error, { status: error.statusCode ?? undefined })
}

export const buildResendEmulator = (): Emulator => {
  const emailIdByIdempotencyKey = new Map<string, string>()

  return {
    name: 'Resend',
    origin: E2E_ENV.RESEND_API_ORIGIN,
    handlers: [
      http.post('/emails', async ({ request }) => {
        if (
          request.headers.get('Authorization') !==
          `Bearer ${E2E_ENV.RESEND_API_KEY}`
        ) {
          return answerError({
            name: 'invalid_api_key',
            message: 'API key is invalid',
            statusCode: HTTP_STATUS.FORBIDDEN
          })
        }

        const options = SEND_EMAIL_SCHEMA.safeParse(await request.json())

        if (!options.success) {
          return answerError({
            name: 'validation_error',
            message: z.prettifyError(options.error),
            statusCode: HTTP_STATUS.UNPROCESSABLE_CONTENT
          })
        }

        const idempotencyKey = request.headers.get('Idempotency-Key')
        const repeatedEmailId =
          idempotencyKey === null
            ? undefined
            : emailIdByIdempotencyKey.get(idempotencyKey)

        if (repeatedEmailId !== undefined) {
          return HttpResponse.json({
            id: repeatedEmailId
          } satisfies CreateEmailResponseSuccess)
        }

        const id = crypto.randomUUID()
        if (idempotencyKey !== null) {
          emailIdByIdempotencyKey.set(idempotencyKey, id)
        }

        return HttpResponse.json({ id } satisfies CreateEmailResponseSuccess)
      })
    ]
  }
}
