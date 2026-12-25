import { describe, expect, it } from 'vitest'
import {
  type BillingInvoice,
  type BillingSubscription,
  countPaidMonths,
  countRenewalsUntil,
  getBillingPeriodFromInterval,
  getPaymentKind,
  getCustomerSince,
  getSubscriptionEnding,
  getSubscriptionState,
  matchIsPremiumSubscriptionStatus
} from '~/helpers/subscription'

describe('getBillingPeriodFromInterval', () => {
  it('should bill a yearly Stripe interval by the year', () => {
    const billingPeriod = getBillingPeriodFromInterval('year')

    expect(billingPeriod).toBe('yearly')
  })
})

const PERIOD_END = new Date('2026-12-01T00:00:00.000Z')

describe('getSubscriptionEnding', () => {
  it('should end a portal cancellation on its cancel date', () => {
    const ending = getSubscriptionEnding({
      cancelAtPeriodEnd: false,
      cancelAt: new Date('2026-11-20T00:00:00.000Z'),
      periodEnd: PERIOD_END
    })

    expect(ending).toStrictEqual({
      kind: 'ends',
      date: new Date('2026-11-20T00:00:00.000Z')
    })
  })

  it('should end a cancellation at period end with the billing period', () => {
    const ending = getSubscriptionEnding({
      cancelAtPeriodEnd: true,
      cancelAt: null,
      periodEnd: PERIOD_END
    })

    expect(ending).toStrictEqual({ kind: 'ends', date: PERIOD_END })
  })

  it('should renew a restored subscription at the end of its billing period', () => {
    const ending = getSubscriptionEnding({
      cancelAtPeriodEnd: false,
      cancelAt: null,
      periodEnd: PERIOD_END
    })

    expect(ending).toStrictEqual({ kind: 'renews', date: PERIOD_END })
  })

  it('should end an ended subscription on the day it ended', () => {
    const ending = getSubscriptionEnding({
      cancelAtPeriodEnd: true,
      cancelAt: null,
      endedAt: new Date('2026-04-10T00:00:00.000Z'),
      periodEnd: PERIOD_END
    })

    expect(ending).toStrictEqual({
      kind: 'ends',
      date: new Date('2026-04-10T00:00:00.000Z')
    })
  })
})

const buildInvoice = (overrides: Partial<BillingInvoice>): BillingInvoice => {
  return {
    id: 'in_a',
    subscriptionId: 'sub_monthly',
    paidAt: new Date('2026-01-10T00:00:00.000Z'),
    amountPaidCents: 399,
    billingReason: 'subscription_cycle',
    ...overrides
  }
}

const SUBSCRIPTIONS = [
  { id: 'sub_monthly', interval: 'month' },
  { id: 'sub_yearly', interval: 'year' }
] as const satisfies readonly Pick<BillingSubscription, 'id' | 'interval'>[]

describe('countPaidMonths', () => {
  it('should leave out free invoices, prorations and invoices outside a subscription', () => {
    const invoices = [
      buildInvoice({ id: 'in_free', amountPaidCents: 0 }),
      buildInvoice({
        id: 'in_proration',
        billingReason: 'subscription_update'
      }),
      buildInvoice({ id: 'in_manual', subscriptionId: null })
    ]

    expect(countPaidMonths([...SUBSCRIPTIONS], invoices)).toBe(0)
  })
})

describe('getPaymentKind', () => {
  it.each([
    ['subscription_create', 'new'],
    ['subscription_cycle', 'renewal'],
    ['subscription_update', 'other']
  ] as const)(
    'should read a %s invoice as a %s payment',
    (billingReason, kind) => {
      expect(getPaymentKind(billingReason)).toBe(kind)
    }
  )
})

describe('countRenewalsUntil', () => {
  const firstPayment = buildInvoice({
    id: 'in_first',
    paidAt: new Date('2026-01-10T00:00:00.000Z'),
    billingReason: 'subscription_create'
  })
  const thirdPayment = buildInvoice({
    id: 'in_third',
    paidAt: new Date('2026-03-10T00:00:00.000Z')
  })
  const invoices = [
    firstPayment,
    buildInvoice({
      id: 'in_second',
      paidAt: new Date('2026-02-10T00:00:00.000Z')
    }),
    buildInvoice({
      id: 'in_proration',
      paidAt: new Date('2026-02-20T00:00:00.000Z'),
      billingReason: 'subscription_update'
    }),
    thirdPayment,
    buildInvoice({
      id: 'in_other_subscription',
      subscriptionId: 'sub_yearly',
      paidAt: new Date('2026-03-01T00:00:00.000Z')
    })
  ]

  it('should rank a renewal among the renewals of its subscription', () => {
    expect(countRenewalsUntil(invoices, thirdPayment)).toBe(2)
  })
})

describe('getCustomerSince', () => {
  it('should start at the first paid subscription', () => {
    const customerSince = getCustomerSince([
      {
        status: 'incomplete_expired',
        startedAt: new Date('2025-06-01T00:00:00.000Z')
      },
      { status: 'active', startedAt: new Date('2026-09-01T00:00:00.000Z') },
      { status: 'canceled', startedAt: new Date('2026-01-10T00:00:00.000Z') }
    ])

    expect(customerSince).toStrictEqual(new Date('2026-01-10T00:00:00.000Z'))
  })
})

describe('getSubscriptionState', () => {
  it('should read a paying subscription without cancellation as active', () => {
    expect(getSubscriptionState({ status: 'active', cancelAt: null })).toBe(
      'active'
    )
  })
})

describe('matchIsPremiumSubscriptionStatus', () => {
  it('should close Premium once Stripe stops retrying', () => {
    expect(matchIsPremiumSubscriptionStatus('unpaid')).toBe(false)
    expect(matchIsPremiumSubscriptionStatus('paused')).toBe(false)
  })
})
