import { Stripe } from 'stripe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { waitUntil } from '@vercel/functions'
import { resolveLikePrisma } from '~/db/__tests__/prisma.fakes'
import { prismaClient } from '~/db/client.server'
import type { Prisma, Subscription } from '~/db/generated/prisma/client'
import { formatPaymentAmount } from '~/helpers/payment-received'
import type { Locale } from '~/paraglide/runtime'
import {
  type FakeResendEmail,
  stubForgetfulResend,
  stubSentEmailTable
} from '~/server/platforms/__tests__/resend.fakes'
import { createFakeStripeClient } from '~/server/platforms/__tests__/stripe.fakes'
import {
  fetchCustomerBilling,
  getStripeClient,
  type StripePaidInvoice,
  toBillingInvoice
} from '~/server/platforms/stripe.server'
import { notifyStripeEvent } from '~/server/subscription/stripe-webhook.server'
import { FRENCH_USER } from '~/server/user/__tests__/user.fakes'

const backgroundWork: Promise<unknown>[] = []

vi.mock(import('@vercel/functions'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    waitUntil: vi.fn<typeof waitUntil>((promise) => {
      backgroundWork.push(promise)
    })
  }
})

vi.mock(import('~/server/platforms/stripe.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    getStripeClient: vi.fn<typeof getStripeClient>(),
    fetchCustomerBilling: vi.fn<typeof fetchCustomerBilling>()
  }
})

const MONTHLY_PRICE_CENTS = 399
const MONTHLY_PRICE = formatPaymentAmount(MONTHLY_PRICE_CENTS)

const { stripeClient, stripeRequests } = createFakeStripeClient({
  responses: {
    'POST /v1/billing_portal/sessions': {
      id: 'bps_test',
      object: 'billing_portal.session',
      url: 'https://billing.stripe.com/p/session/test'
    }
  }
})

type ActivityRow = Pick<
  Prisma.ActivityEventCreateManyInput,
  'type' | 'userId' | 'dedupKey'
>

const stubActivityEventTable = () => {
  const activityRows: ActivityRow[] = []

  vi.spyOn(prismaClient.activityEvent, 'createMany').mockImplementation(
    (args) => {
      const data = args?.data ?? []
      const rows = Array.isArray(data) ? data : [data]
      const newRows = rows.filter(({ dedupKey }) => {
        return (
          !dedupKey ||
          !activityRows.some((row) => {
            return row.dedupKey === dedupKey
          })
        )
      })

      activityRows.push(
        ...newRows.map(({ type, userId, dedupKey }) => {
          return { type, userId, dedupKey }
        })
      )

      return resolveLikePrisma({ count: newRows.length })
    }
  )

  return { activityRows }
}

type SideEffects = {
  deliveredEmails: FakeResendEmail[]
  activityRows: ActivityRow[]
}

const sideEffects: SideEffects = { deliveredEmails: [], activityRows: [] }

const stubUser = (locale: Locale) => {
  const user = { ...FRENCH_USER, locale }

  vi.spyOn(prismaClient.user, 'findFirst').mockResolvedValue(user)
  vi.spyOn(prismaClient.user, 'findUnique').mockResolvedValue(user)
}

const stubCustomerBilling = (invoices: StripePaidInvoice[]) => {
  vi.mocked(fetchCustomerBilling).mockResolvedValue({
    subscriptions: [
      {
        id: 'sub_test',
        customerId: 'cus_test',
        status: 'active',
        interval: 'month',
        amountCents: MONTHLY_PRICE_CENTS,
        startedAt: new Date('2026-08-06T00:00:00.000Z'),
        canceledAt: null,
        cancelAt: null,
        cancelAtPeriodEnd: false,
        endedAt: null,
        periodEnd: null
      }
    ],
    invoices: invoices.map((invoice) => {
      return toBillingInvoice(invoice)
    })
  })
}

const PREMIUM_SUBSCRIPTION_ROW = {
  id: 'subscription-row',
  plan: 'premium',
  referenceId: FRENCH_USER.id,
  stripeCustomerId: 'cus_test',
  stripeSubscriptionId: 'sub_test',
  status: 'active',
  periodStart: new Date('2026-08-06T00:00:00.000Z'),
  periodEnd: new Date('2026-09-06T00:00:00.000Z'),
  cancelAtPeriodEnd: false,
  cancelAt: null,
  canceledAt: null,
  seats: 1,
  billingInterval: 'month',
  trialStart: null,
  trialEnd: null,
  endedAt: null,
  stripeScheduleId: null
} as const satisfies Subscription

const stubSubscriptionRow = (status: string | null) => {
  vi.spyOn(prismaClient.subscription, 'findFirst').mockResolvedValue(
    status === null ? null : { ...PREMIUM_SUBSCRIPTION_ROW, status }
  )
}

const startFromScratch = () => {
  backgroundWork.length = 0
  stripeRequests.length = 0
  vi.mocked(getStripeClient).mockReturnValue(stripeClient)
  stubUser('fr')
  stubCustomerBilling([])
  stubSubscriptionRow('active')
  stubSentEmailTable()
  sideEffects.deliveredEmails = stubForgetfulResend().deliveredEmails
  sideEffects.activityRows = stubActivityEventTable().activityRows
}

const settleBackgroundWork = async () => {
  await Promise.all(backgroundWork.splice(0))
}

const deliverFromScratch = async (
  times: number,
  handleEvent: () => Promise<void>
) => {
  startFromScratch()

  for (let delivery = 0; delivery < times; delivery += 1) {
    // oxlint-disable-next-line no-await-in-loop -- a replay arrives after the first delivery settled
    await handleEvent()
    // oxlint-disable-next-line no-await-in-loop -- a replay arrives after the first delivery settled
    await settleBackgroundWork()
  }

  return { ...sideEffects }
}

type ToStripeEventParams = {
  type: Stripe.Event['type']
  object: object
  id?: string
}

const toStripeEvent = ({
  id = 'evt_test',
  type,
  object
}: ToStripeEventParams) => {
  return stripeClient.webhooks.constructEventWithoutVerification(
    JSON.stringify({ id, object: 'event', type, data: { object } })
  )
}

type BuildPaymentFailedEventParams = {
  eventId: string
  invoiceId: string
  attemptCount: number
}

const buildPaymentFailedEvent = ({
  eventId,
  invoiceId,
  attemptCount
}: BuildPaymentFailedEventParams) => {
  return toStripeEvent({
    id: eventId,
    type: 'invoice.payment_failed',
    object: {
      id: invoiceId,
      customer: 'cus_test',
      attempt_count: attemptCount
    }
  })
}

const buildSubscriptionDeletedEvent = (
  reason: Stripe.Subscription.CancellationDetails.Reason | null
) => {
  return toStripeEvent({
    type: 'customer.subscription.deleted',
    object: {
      id: 'sub_test',
      cancellation_details: {
        comment: null,
        feedback: null,
        feedback_option: null,
        reason
      }
    }
  })
}

const buildCheckoutCompletedEvent = (
  paymentStatus: Stripe.Checkout.Session.PaymentStatus
) => {
  return toStripeEvent({
    type: 'checkout.session.completed',
    object: {
      id: 'cs_test',
      mode: 'subscription',
      subscription: 'sub_test',
      payment_status: paymentStatus
    }
  })
}

type BuildPaidInvoiceParams = {
  id: string
  paidAt: number
  billingReason: Stripe.Invoice.BillingReason
}

const buildPaidInvoice = ({
  id,
  paidAt,
  billingReason
}: BuildPaidInvoiceParams): StripePaidInvoice => {
  return {
    id,
    customer: 'cus_test',
    customer_name: null,
    customer_email: 'alan@example.test',
    created: paidAt,
    amount_paid: MONTHLY_PRICE_CENTS,
    billing_reason: billingReason,
    status_transitions: {
      finalized_at: paidAt,
      marked_uncollectible_at: null,
      paid_at: paidAt,
      voided_at: null
    },
    parent: {
      type: 'subscription_details',
      quote_details: null,
      subscription_details: { metadata: null, subscription: 'sub_test' }
    }
  }
}

const FIRST_PAYMENT = buildPaidInvoice({
  id: 'in_first',
  paidAt: 1_786_000_000,
  billingReason: 'subscription_create'
})

const SECOND_PAYMENT = buildPaidInvoice({
  id: 'in_second',
  paidAt: 1_788_600_000,
  billingReason: 'subscription_cycle'
})

const THIRD_PAYMENT = buildPaidInvoice({
  id: 'in_third',
  paidAt: 1_791_200_000,
  billingReason: 'subscription_cycle'
})

const toPaidEvent = (invoice: StripePaidInvoice) => {
  return toStripeEvent({ type: 'invoice.paid', object: invoice })
}

const confirmCheckout = async () => {
  await notifyStripeEvent(buildCheckoutCompletedEvent('paid'))
}

const payFirstInvoice = async () => {
  stubCustomerBilling([FIRST_PAYMENT])
  await notifyStripeEvent(toPaidEvent(FIRST_PAYMENT))
}

const failFirstPayment = async () => {
  await notifyStripeEvent(
    buildPaymentFailedEvent({
      eventId: 'evt_payment_failed',
      invoiceId: 'in_first',
      attemptCount: 1
    })
  )
}

const endUnpaidSubscription = async () => {
  stubSubscriptionRow('canceled')
  await notifyStripeEvent(buildSubscriptionDeletedEvent('payment_failed'))
}

describe('notifying from a Stripe webhook', () => {
  beforeEach(() => {
    startFromScratch()
  })

  afterEach(settleBackgroundWork)

  describe('a failed invoice payment', () => {
    it.each([
      ['en', 'Payment failed for your Petit Meme subscription']
    ] as const)(
      'should send the %s payment failed email on the first failed attempt',
      async (locale, subject) => {
        stubUser(locale)

        await failFirstPayment()
        await settleBackgroundWork()

        expect(sideEffects.deliveredEmails).toMatchObject([
          { to: 'alan@example.test', subject }
        ])
      }
    )

    it.each([
      ['fr', 'https://www.petit-meme.io/settings'],
      ['en', 'https://www.petit-meme.io/en/settings']
    ] as const)(
      'should link the %s email to a portal that signs the User in again once the link has expired',
      async (locale, returnUrl) => {
        stubUser(locale)

        await failFirstPayment()

        expect(stripeRequests).toStrictEqual([
          {
            route: 'POST /v1/billing_portal/sessions',
            body: new URLSearchParams({
              customer: 'cus_test',
              return_url: returnUrl,
              'after_expiration[type]': 'customer_login'
            })
          }
        ])
      }
    )

    it('should still send the email when Stripe refuses to renew an expired link', async () => {
      vi.spyOn(
        stripeClient.billingPortal.sessions,
        'create'
      ).mockRejectedValueOnce(
        new Stripe.errors.StripeInvalidRequestError({
          type: 'invalid_request_error',
          message: 'Enable customer login'
        })
      )

      await failFirstPayment()
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toHaveLength(1)
      expect(stripeRequests).toStrictEqual([
        {
          route: 'POST /v1/billing_portal/sessions',
          body: new URLSearchParams({
            customer: 'cus_test',
            return_url: 'https://www.petit-meme.io/settings'
          })
        }
      ])
    })

    it('should send nothing on a retry of the same invoice', async () => {
      await notifyStripeEvent(
        buildPaymentFailedEvent({
          eventId: 'evt_retry',
          invoiceId: 'in_first',
          attemptCount: 2
        })
      )
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toStrictEqual([])
    })

    it('should send it again when the next invoice fails', async () => {
      await failFirstPayment()
      await notifyStripeEvent(
        buildPaymentFailedEvent({
          eventId: 'evt_next_period',
          invoiceId: 'in_next_renewal',
          attemptCount: 1
        })
      )
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toHaveLength(2)
    })
  })

  describe('a subscription that ends', () => {
    it.each([
      ['en', 'Your Petit Meme Premium subscription has ended']
    ] as const)(
      'should send the %s subscription ended email when the payment never went through',
      async (locale, subject) => {
        stubUser(locale)

        await endUnpaidSubscription()
        await settleBackgroundWork()

        expect(sideEffects.deliveredEmails).toMatchObject([
          { to: 'alan@example.test', subject }
        ])
      }
    )

    it.each(['payment_disputed'] as const)(
      'should send nothing when the subscription ends for the %s reason',
      async (reason) => {
        stubSubscriptionRow('canceled')
        await notifyStripeEvent(buildSubscriptionDeletedEvent(reason))
        await settleBackgroundWork()

        expect(sideEffects.deliveredEmails).toStrictEqual([])
      }
    )
  })

  describe('a subscription deleted in Stripe', () => {
    it('should fail, so Stripe retries, while the database still reads the subscription as Premium', async () => {
      await expect(
        notifyStripeEvent(buildSubscriptionDeletedEvent('payment_failed'))
      ).rejects.toThrow('sub_test')

      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toStrictEqual([])
    })

    it('should announce nothing when the User and their subscription are gone', async () => {
      stubSubscriptionRow(null)

      await notifyStripeEvent(buildSubscriptionDeletedEvent('payment_failed'))
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toStrictEqual([])
    })
  })

  describe('a completed checkout', () => {
    it('should confirm Premium to the User and record the subscription once', async () => {
      await confirmCheckout()
      await settleBackgroundWork()

      expect(sideEffects).toStrictEqual({
        deliveredEmails: [
          {
            to: 'alan@example.test',
            subject: 'Ton abonnement Premium Petit Meme est activé !',
            idempotencyKey: 'subscription-confirmed/sub_test'
          }
        ],
        activityRows: [
          {
            type: 'SUBSCRIPTION',
            userId: FRENCH_USER.id,
            dedupKey: 'subscription/sub_test'
          }
        ]
      })
    })

    it.each(['incomplete', null])(
      'should fail, so Stripe retries, while the database reads the paid subscription as %s',
      async (status) => {
        stubSubscriptionRow(status)

        await expect(confirmCheckout()).rejects.toThrow('cs_test')

        await settleBackgroundWork()

        expect(sideEffects.deliveredEmails).toStrictEqual([])
      }
    )

    it('should leave a replayed checkout alone once its subscription ended', async () => {
      stubSubscriptionRow('canceled')

      await expect(confirmCheckout()).resolves.toBeUndefined()
    })

    it('should confirm nothing while the payment of the checkout is still pending', async () => {
      stubSubscriptionRow('incomplete')

      await notifyStripeEvent(buildCheckoutCompletedEvent('unpaid'))
      await settleBackgroundWork()

      expect(sideEffects).toStrictEqual({
        deliveredEmails: [],
        activityRows: []
      })
    })
  })

  describe('a paid invoice', () => {
    it('should tell the Creator about a new subscription', async () => {
      await payFirstInvoice()
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toStrictEqual([
        {
          to: 'hello@petit-meme.io',
          subject: `Nouvel abonnement : ${MONTHLY_PRICE} de Alan`,
          idempotencyKey: 'payment-received/in_first'
        }
      ])
    })

    it('should number a renewal among the renewals of its subscription', async () => {
      stubCustomerBilling([THIRD_PAYMENT, SECOND_PAYMENT, FIRST_PAYMENT])

      await notifyStripeEvent(toPaidEvent(THIRD_PAYMENT))
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toMatchObject([
        { subject: `Renouvellement n°2 : ${MONTHLY_PRICE} de Alan` }
      ])
    })

    it('should count the renewal even before Stripe lists its invoice', async () => {
      stubCustomerBilling([FIRST_PAYMENT])

      await notifyStripeEvent(toPaidEvent(SECOND_PAYMENT))
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toMatchObject([
        { subject: `Renouvellement n°1 : ${MONTHLY_PRICE} de Alan` }
      ])
    })

    it('should send nothing for an invoice with nothing paid', async () => {
      await notifyStripeEvent(toPaidEvent({ ...FIRST_PAYMENT, amount_paid: 0 }))
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toStrictEqual([])
    })
  })

  describe('a Stripe event delivered twice, after Resend forgot its key', () => {
    it('should confirm a completed checkout once, with one email and one activity row', async () => {
      const once = await deliverFromScratch(1, confirmCheckout)
      const twice = await deliverFromScratch(2, confirmCheckout)

      expect(once.deliveredEmails).toHaveLength(1)
      expect(once.activityRows).toHaveLength(1)
      expect(twice).toStrictEqual(once)
    })

    it.each([
      ['tell the Creator about a paid invoice', payFirstInvoice],
      ['warn about a failed payment', failFirstPayment],
      ['announce the end of an unpaid subscription', endUnpaidSubscription]
    ])('should %s once', async (_action, handleEvent) => {
      const once = await deliverFromScratch(1, handleEvent)
      const twice = await deliverFromScratch(2, handleEvent)

      expect(once.deliveredEmails).toHaveLength(1)
      expect(twice).toStrictEqual(once)
    })
  })
})
