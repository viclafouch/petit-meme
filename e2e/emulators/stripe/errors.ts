import { HTTP_STATUS } from '~/constants/http'

const STRIPE_ERROR_CODES_URL = 'https://docs.stripe.com/error-codes'

export type StripeErrorObject = {
  type: 'invalid_request_error' | 'api_error'
  message: string
  code?: string
  param?: string
  doc_url?: string
}

export class StripeEmulatorError extends Error {
  readonly status: number

  readonly error: StripeErrorObject

  constructor(status: number, error: StripeErrorObject) {
    super(error.message)
    this.name = 'StripeEmulatorError'
    this.status = status
    this.error = error
  }
}

export const invalidRequest = (message: string, param?: string) => {
  return new StripeEmulatorError(HTTP_STATUS.BAD_REQUEST, {
    type: 'invalid_request_error',
    message,
    param
  })
}

export const missingParam = (param: string) => {
  return new StripeEmulatorError(HTTP_STATUS.BAD_REQUEST, {
    type: 'invalid_request_error',
    code: 'parameter_missing',
    message: `Missing required param: ${param}.`,
    param,
    doc_url: `${STRIPE_ERROR_CODES_URL}#parameter-missing`
  })
}

export const resourceMissing = (
  objectName: string,
  id: string,
  param = 'id'
) => {
  return new StripeEmulatorError(HTTP_STATUS.NOT_FOUND, {
    type: 'invalid_request_error',
    code: 'resource_missing',
    message: `No such ${objectName}: '${id}'`,
    param,
    doc_url: `${STRIPE_ERROR_CODES_URL}#resource-missing`
  })
}

export const notEmulated = (message: string) => {
  return new StripeEmulatorError(HTTP_STATUS.NOT_IMPLEMENTED, {
    type: 'api_error',
    message: `The Stripe emulator ${message}: add it to e2e/emulators/stripe, shaped like the real API`
  })
}
