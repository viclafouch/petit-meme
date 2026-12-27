import { expect } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { PREMIUM_PLAN_NAME } from '~/constants/plan'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { findSubscription } from './checkout-flow'
import { E2E_ROLES } from './constants'
import { E2E_STRIPE_PRICE_IDS } from './env'
import { test } from './fixtures'
import {
  createStripeSubscription,
  getStripeCustomerId
} from './stripe-customer'
import { postStripeEvent, sendStripeEvent } from './stripe-event'

const FAILED_INVOICE_ID = 'in_e2e_failed'

const expectEmailSent = async (idempotencyKey: string) => {
  await expect
    .poll(() => {
      return countRows(db.orm.public.SentEmail.where({ idempotencyKey }))
    })
    .toBe(1)
}

test.describe('the Stripe webhook', () => {
  test('follows a subscription from its first payment to its end for non-payment', async () => {
    const customerId = await getStripeCustomerId(E2E_ROLES.billing.id)
    const subscription = await createStripeSubscription({
      customerId,
      priceId: E2E_STRIPE_PRICE_IDS.monthly
    })

    await sendStripeEvent('customer.subscription.created', subscription)

    expect(await findSubscription(E2E_ROLES.billing.id)).toMatchObject({
      plan: PREMIUM_PLAN_NAME,
      status: 'active',
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id
    })

    const {
      data: [invoice]
    } = await getStripeClient().invoices.list({
      customer: customerId,
      status: 'paid'
    })

    await sendStripeEvent('invoice.paid', invoice ?? {})
    await expectEmailSent(`payment-received/${invoice?.id}`)

    await sendStripeEvent('invoice.payment_failed', {
      ...invoice,
      id: FAILED_INVOICE_ID,
      status: 'open',
      attempt_count: 1
    })
    await expectEmailSent(`payment-failed/${FAILED_INVOICE_ID}`)

    await sendStripeEvent('customer.subscription.updated', {
      ...subscription,
      status: 'past_due'
    })

    expect(await findSubscription(E2E_ROLES.billing.id)).toMatchObject({
      status: 'past_due'
    })

    await sendStripeEvent('customer.subscription.deleted', {
      ...subscription,
      status: 'canceled',
      cancellation_details: {
        comment: null,
        feedback: null,
        reason: 'payment_failed'
      }
    })

    expect(await findSubscription(E2E_ROLES.billing.id)).toMatchObject({
      status: 'canceled'
    })
    await expectEmailSent(`subscription-ended/${subscription.id}`)
  })

  test('refuses an event signed with another secret', async () => {
    const { status } = await postStripeEvent({
      type: 'invoice.paid',
      object: {},
      secret: 'whsec_not_ours'
    })

    expect(status).toBe(HTTP_STATUS.BAD_REQUEST)
  })
})
