import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { captureWithFeature } from '~/lib/sentry'
import {
  createFakeStripeClient,
  type FakeStripeFailure
} from '~/server/platforms/__tests__/stripe.fakes'
import { expireOpenCheckoutSessions } from '~/server/subscription/stripe-checkout.server'

vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

const buildOpenCheckoutSession = (id: string) => {
  return { id, object: 'checkout.session', status: 'open' }
}

const EXPIRED_SESSION_ANSWER = { object: 'checkout.session', status: 'expired' }

const OPEN_CHECKOUT_SESSIONS = {
  'GET /v1/checkout/sessions': {
    object: 'list',
    has_more: false,
    data: [
      buildOpenCheckoutSession('cs_first_tab'),
      buildOpenCheckoutSession('cs_second_tab')
    ]
  },
  'POST /v1/checkout/sessions/cs_first_tab/expire': {
    id: 'cs_first_tab',
    ...EXPIRED_SESSION_ANSWER
  },
  'POST /v1/checkout/sessions/cs_second_tab/expire': {
    id: 'cs_second_tab',
    ...EXPIRED_SESSION_ANSWER
  }
}

const NOT_EXPIREABLE: FakeStripeFailure = {
  status: HTTP_STATUS.BAD_REQUEST,
  type: 'invalid_request_error',
  code: 'checkout_session_not_expireable'
}

const expireWithFakeStripe = async (
  failures: Record<string, FakeStripeFailure> = {}
) => {
  const { stripeClient, stripeRequests } = createFakeStripeClient({
    responses: OPEN_CHECKOUT_SESSIONS,
    failures
  })

  await expireOpenCheckoutSessions({ stripeClient, customerId: 'cus_test' })

  return stripeRequests.map(({ route }) => {
    return route
  })
}

describe('opening a new checkout', () => {
  beforeEach(() => {
    vi.mocked(captureWithFeature).mockClear()
  })

  it('should expire every checkout the customer left open, so only the newest can be paid', async () => {
    const routes = await expireWithFakeStripe()

    expect(routes).toStrictEqual([
      'GET /v1/checkout/sessions',
      'POST /v1/checkout/sessions/cs_first_tab/expire',
      'POST /v1/checkout/sessions/cs_second_tab/expire'
    ])
  })

  it('should still expire the others when one checkout completed meanwhile', async () => {
    const routes = await expireWithFakeStripe({
      'POST /v1/checkout/sessions/cs_first_tab/expire': NOT_EXPIREABLE
    })

    expect(routes).toContain('POST /v1/checkout/sessions/cs_second_tab/expire')
    expect(captureWithFeature).not.toHaveBeenCalled()
  })

  it('should let the new checkout open, and report, when Stripe cannot list the open ones', async () => {
    await expect(
      expireWithFakeStripe({
        'GET /v1/checkout/sessions': {
          status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
          type: 'api_error',
          code: 'internal'
        }
      })
    ).resolves.toStrictEqual(['GET /v1/checkout/sessions'])
    expect(captureWithFeature).toHaveBeenCalledTimes(1)
  })
})
