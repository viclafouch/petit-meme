import { randomUUID } from 'node:crypto'
import type { Stripe } from 'stripe'
import { expect, request } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { STRIPE_API_VERSION } from '~/constants/stripe'
import { toUnixSeconds } from '~/helpers/date'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { E2E_BASE_URL, E2E_STRIPE_WEBHOOK_SECRET } from './env'

const STRIPE_WEBHOOK_PATHNAME = '/api/auth/stripe/webhook'

type PostStripeEventParams = {
  type: Stripe.Event['type']
  object: object
  secret: string
}

export const postStripeEvent = async ({
  type,
  object,
  secret
}: PostStripeEventParams) => {
  const payload = JSON.stringify({
    id: `evt_e2e_${randomUUID()}`,
    object: 'event',
    type,
    api_version: STRIPE_API_VERSION,
    created: toUnixSeconds(new Date()),
    livemode: false,
    data: { object }
  })
  const stripeRequest = await request.newContext({
    baseURL: E2E_BASE_URL,
    storageState: { cookies: [], origins: [] }
  })
  const response = await stripeRequest.post(STRIPE_WEBHOOK_PATHNAME, {
    headers: {
      'content-type': 'application/json',
      'stripe-signature': getStripeClient().webhooks.generateTestHeaderString({
        payload,
        secret
      })
    },
    data: payload
  })
  const answer = { status: response.status(), body: await response.text() }
  await stripeRequest.dispose()

  return answer
}

export const sendStripeEvent = async (
  type: Stripe.Event['type'],
  object: object
) => {
  const { status, body } = await postStripeEvent({
    type,
    object,
    secret: E2E_STRIPE_WEBHOOK_SECRET
  })

  expect(status, body).toBe(HTTP_STATUS.OK)
}
