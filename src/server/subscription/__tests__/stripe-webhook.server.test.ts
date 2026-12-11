import type { Stripe } from 'stripe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveLikePrisma } from '~/db/__tests__/prisma.fakes'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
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
import {
  notifyPaymentFailed,
  notifyPaymentReceived,
  notifySubscriptionConfirmed,
  notifySubscriptionEnded
} from '~/server/subscription/stripe-webhook.server'
import { FRENCH_USER } from '~/server/user/__tests__/user.fakes'

const backgroundWork: Promise<unknown>[] = []

const VERCEL_REQUEST_CONTEXT = Symbol.for('@vercel/request-context')

const stubVercelRequestContext = () => {
  vi.stubGlobal(VERCEL_REQUEST_CONTEXT, {
    get: () => {
      return {
        waitUntil: (promise: Promise<unknown>) => {
          backgroundWork.push(promise)
        }
      }
    }
  })
}

vi.mock(import('~/server/platforms/stripe.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    getStripeClient: vi.fn<typeof getStripeClient>(),
    fetchCustomerBilling: vi.fn<typeof fetchCustomerBilling>()
  }
})

const MONTHLY_PRICE_CENTS = 399
const MONTHLY_PRICE = formatPaymentAmount(MONTHLY_PRICE_CENTS)

const { stripeClient } = createFakeStripeClient({
  responses: {
    'POST /v1/billing_portal/sessions': {
      id: 'bps_test',
      object: 'billing_portal.session',
      url: 'https://billing.stripe.com/p/session/test'
    },
    'GET /v1/subscriptions/sub_test': {
      id: 'sub_test',
      object: 'subscription',
      customer: 'cus_test',
      status: 'active',
      start_date: 1_790_000_000,
      cancel_at_period_end: false,
      cancel_at: null,
      canceled_at: null,
      ended_at: null,
      items: {
        object: 'list',
        data: [
          {
            id: 'si_test',
            object: 'subscription_item',
            quantity: 1,
            current_period_end: 1_792_592_000,
            price: {
              id: 'price_monthly',
              object: 'price',
              unit_amount: MONTHLY_PRICE_CENTS,
              recurring: { interval: 'month' }
            }
          }
        ]
      }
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

const startFromScratch = () => {
  vi.restoreAllMocks()
  backgroundWork.length = 0
  stubVercelRequestContext()
  vi.mocked(getStripeClient).mockReturnValue(stripeClient)
  stubUser('fr')
  stubCustomerBilling([])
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
  return {
    id: eventId,
    data: {
      object: {
        id: invoiceId,
        customer: 'cus_test',
        attempt_count: attemptCount
      }
    }
  }
}

const buildEndedSubscription = (
  reason: Stripe.Subscription.CancellationDetails.Reason | null
) => {
  return {
    id: 'sub_test',
    cancellation_details: {
      comment: null,
      feedback: null,
      feedback_option: null,
      reason
    }
  }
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
  return { data: { object: invoice } }
}

const confirmCheckout = async () => {
  await notifySubscriptionConfirmed({
    userId: FRENCH_USER.id,
    planName: 'premium',
    billingInterval: 'month',
    stripeSubscription: await stripeClient.subscriptions.retrieve('sub_test')
  })
}

const payFirstInvoice = async () => {
  stubCustomerBilling([FIRST_PAYMENT])
  await notifyPaymentReceived(toPaidEvent(FIRST_PAYMENT))
}

const failFirstPayment = async () => {
  await notifyPaymentFailed(
    buildPaymentFailedEvent({
      eventId: 'evt_payment_failed',
      invoiceId: 'in_first',
      attemptCount: 1
    })
  )
}

const endUnpaidSubscription = async () => {
  await notifySubscriptionEnded({
    userId: FRENCH_USER.id,
    stripeSubscription: buildEndedSubscription('payment_failed')
  })
}

describe('notifying from a Stripe webhook', () => {
  beforeEach(() => {
    startFromScratch()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  describe('a failed invoice payment', () => {
    it.each([
      ['fr', 'Échec de paiement pour ton abonnement Petit Meme'],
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

    it('should send nothing on a retry of the same invoice', async () => {
      await notifyPaymentFailed(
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
      await notifyPaymentFailed(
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
      ['fr', 'Ton abonnement Premium Petit Meme a pris fin'],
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

    it.each(['cancellation_requested', 'payment_disputed', null] as const)(
      'should send nothing when the subscription ends for the %s reason',
      async (reason) => {
        await notifySubscriptionEnded({
          userId: FRENCH_USER.id,
          stripeSubscription: buildEndedSubscription(reason)
        })
        await settleBackgroundWork()

        expect(sideEffects.deliveredEmails).toStrictEqual([])
      }
    )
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

      await notifyPaymentReceived(toPaidEvent(THIRD_PAYMENT))
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toMatchObject([
        { subject: `Renouvellement n°2 : ${MONTHLY_PRICE} de Alan` }
      ])
    })

    it('should count the renewal even before Stripe lists its invoice', async () => {
      stubCustomerBilling([FIRST_PAYMENT])

      await notifyPaymentReceived(toPaidEvent(SECOND_PAYMENT))
      await settleBackgroundWork()

      expect(sideEffects.deliveredEmails).toMatchObject([
        { subject: `Renouvellement n°1 : ${MONTHLY_PRICE} de Alan` }
      ])
    })

    it('should send nothing for an invoice with nothing paid', async () => {
      await notifyPaymentReceived(
        toPaidEvent({ ...FIRST_PAYMENT, amount_paid: 0 })
      )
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
