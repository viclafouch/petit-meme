import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { captureWithFeature } from '~/lib/sentry'
import { cancelSubscriptionAndNotifyBan } from '~/server/admin/user/user-moderation.server'
import {
  stubForgetfulResend,
  stubSentEmailTable
} from '~/server/platforms/__tests__/resend.fakes'
import {
  createFakeStripeClient,
  type FakeStripeFailure
} from '~/server/platforms/__tests__/stripe.fakes'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { FRENCH_USER } from '~/server/user/__tests__/user.fakes'

vi.mock(import('~/server/platforms/stripe.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    getStripeClient: vi.fn<typeof getStripeClient>()
  }
})

vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

const LIST_ROUTE = 'GET /v1/subscriptions'
const UPDATE_ROUTE = 'POST /v1/subscriptions/sub_test'

const STRIPE_OUTAGE = {
  status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  type: 'api_error',
  code: 'internal_error'
} as const satisfies FakeStripeFailure

type BanSubscriberParams = {
  statuses: string[]
  failures?: Record<string, FakeStripeFailure>
}

const banSubscriber = async ({ statuses, failures }: BanSubscriberParams) => {
  const { stripeClient, stripeRequests } = createFakeStripeClient({
    responses: {
      [LIST_ROUTE]: {
        object: 'list',
        has_more: false,
        data: statuses.map((status) => {
          return { id: 'sub_test', object: 'subscription', status }
        })
      },
      [UPDATE_ROUTE]: { id: 'sub_test', object: 'subscription' }
    },
    failures
  })
  vi.mocked(getStripeClient).mockReturnValue(stripeClient)
  const { deliveredEmails } = stubForgetfulResend()

  const subscriptionOutcome = await cancelSubscriptionAndNotifyBan({
    bannedUser: FRENCH_USER,
    banReason: 'Spam'
  })
  await vi.waitFor(() => {
    expect(deliveredEmails).toHaveLength(1)
  })

  return {
    subscriptionOutcome,
    updates: stripeRequests.filter(({ route }) => {
      return route === UPDATE_ROUTE
    })
  }
}

describe('cancelSubscriptionAndNotifyBan', () => {
  beforeEach(() => {
    vi.mocked(captureWithFeature).mockReset()
    stubSentEmailTable()
  })

  it('should answer once Stripe has set the subscription to end', async () => {
    const { subscriptionOutcome, updates } = await banSubscriber({
      statuses: ['active']
    })

    expect(subscriptionOutcome).toBe('ending')
    expect(updates).toStrictEqual([
      {
        route: UPDATE_ROUTE,
        body: new URLSearchParams({ cancel_at_period_end: 'true' })
      }
    ])
  })

  it('should leave Stripe alone when nothing runs', async () => {
    const { subscriptionOutcome, updates } = await banSubscriber({
      statuses: []
    })

    expect(subscriptionOutcome).toBe('none')
    expect(updates).toStrictEqual([])
  })

  it.each([LIST_ROUTE, UPDATE_ROUTE])(
    'should tell its caller and Sentry when %s fails, and still email the User',
    async (route) => {
      const { subscriptionOutcome } = await banSubscriber({
        statuses: ['active'],
        failures: { [route]: STRIPE_OUTAGE }
      })

      expect(subscriptionOutcome).toBe('failed')
      expect(captureWithFeature).toHaveBeenCalledExactlyOnceWith(
        expect.any(Error),
        'admin-ban'
      )
    }
  )
})
