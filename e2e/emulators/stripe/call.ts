import { HttpResponse } from 'msw/http'
import { HTTP_STATUS } from '~/constants/http'
import { E2E_ENV } from '../../env'
import { EMULATED_API_VERSION, STRIPE_CHANGELOG_URL } from './account'
import { invalidRequest, StripeEmulatorError } from './errors'
import { type FormFields, parseFormFields } from './form'
import { buildId, ID_LENGTH } from './ids'
import type { StripeAnswer, StripeAnswerBody, StripeState } from './state'

type PathParams = Record<string, string | readonly string[] | undefined>

type StripeCall = {
  fields: FormFields
  params: PathParams
  requestId: string
}

type StripeResolverParams = {
  request: Request
  params: PathParams
}

type StripeEndpoint = (call: StripeCall) => StripeAnswerBody

const API_KEY_VISIBLE_START = 8
const API_KEY_VISIBLE_END = 4

const MISSING_API_KEY_MESSAGE =
  "You did not provide an API key. You need to provide your API key in the Authorization header, using Bearer auth (e.g. 'Authorization: Bearer YOUR_SECRET_KEY')."

const answerJson = (
  { status, body }: StripeAnswer,
  headers: Record<string, string>
) => {
  const retryHeaders: Record<string, string> =
    status < HTTP_STATUS.BAD_REQUEST ? {} : { 'Stripe-Should-Retry': 'false' }

  return new HttpResponse(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      ...retryHeaders,
      'Content-Type': 'application/json'
    }
  })
}

const maskApiKey = (apiKey: string) => {
  const hiddenLength = Math.max(
    apiKey.length - API_KEY_VISIBLE_START - API_KEY_VISIBLE_END,
    0
  )

  return `${apiKey.slice(0, API_KEY_VISIBLE_START)}${'*'.repeat(hiddenLength)}${apiKey.slice(apiKey.length - API_KEY_VISIBLE_END)}`
}

const findRefusal = (request: Request) => {
  const authorization = request.headers.get('Authorization')

  if (authorization === null) {
    return new StripeEmulatorError(HTTP_STATUS.UNAUTHORIZED, {
      type: 'invalid_request_error',
      message: MISSING_API_KEY_MESSAGE
    })
  }

  const apiKey = authorization.replace(/^Bearer /u, '')

  if (apiKey !== E2E_ENV.STRIPE_SECRET_KEY) {
    return new StripeEmulatorError(HTTP_STATUS.UNAUTHORIZED, {
      type: 'invalid_request_error',
      message: `Invalid API Key provided: ${maskApiKey(apiKey)}`
    })
  }

  const version = request.headers.get('Stripe-Version')

  if (version !== EMULATED_API_VERSION) {
    return invalidRequest(
      `The Stripe emulator speaks API version ${EMULATED_API_VERSION}, the request asked for ${version ?? 'the account default'}. After an API version bump, update the shapes in e2e/emulators/stripe to the new version, then its EMULATED_API_VERSION: ${STRIPE_CHANGELOG_URL}`
    )
  }

  return null
}

const readFormFields = async (request: Request) => {
  if (request.method === 'GET' || request.method === 'DELETE') {
    return parseFormFields(new URL(request.url).searchParams)
  }

  return parseFormFields(new URLSearchParams(await request.text()))
}

const toErrorAnswer = (error: unknown): StripeAnswer => {
  if (!(error instanceof StripeEmulatorError)) {
    throw error instanceof Error ? error : new Error(String(error))
  }

  if (error.status === HTTP_STATUS.NOT_IMPLEMENTED) {
    console.error(`[emulator] ${error.message}`)
  }

  return { status: error.status, body: { error: error.error } }
}

const runEndpoint = async (
  endpoint: StripeEndpoint,
  { request, params }: StripeResolverParams,
  requestId: string
): Promise<StripeAnswer> => {
  try {
    const fields = await readFormFields(request)

    return {
      status: HTTP_STATUS.OK,
      body: endpoint({ fields, params, requestId })
    }
  } catch (error) {
    return toErrorAnswer(error)
  }
}

const toReplayKey = (request: Request) => {
  const idempotencyKey =
    request.method === 'POST' ? request.headers.get('Idempotency-Key') : null

  return idempotencyKey === null
    ? null
    : `${new URL(request.url).pathname} ${idempotencyKey}`
}

export const answerStripeCall = (
  state: StripeState,
  endpoint: StripeEndpoint
) => {
  return async (resolverParams: StripeResolverParams) => {
    const requestId = buildId('req', ID_LENGTH.short)
    const refusal = findRefusal(resolverParams.request)

    if (refusal !== null) {
      return answerJson(toErrorAnswer(refusal), { 'Request-Id': requestId })
    }

    const replayKey = toReplayKey(resolverParams.request)
    const replayedAnswer =
      replayKey === null
        ? undefined
        : state.answersByIdempotencyKey.get(replayKey)

    if (replayedAnswer !== undefined) {
      return answerJson(replayedAnswer, {
        'Request-Id': requestId,
        'Idempotent-Replayed': 'true'
      })
    }

    const answer = await runEndpoint(endpoint, resolverParams, requestId)

    if (
      replayKey !== null &&
      answer.status < HTTP_STATUS.INTERNAL_SERVER_ERROR
    ) {
      state.answersByIdempotencyKey.set(replayKey, answer)
    }

    return answerJson(answer, { 'Request-Id': requestId })
  }
}

export const readPathParam = (params: PathParams, name: string) => {
  return String(params[name])
}
