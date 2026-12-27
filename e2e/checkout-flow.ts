import type { Stripe } from 'stripe'
import { expect, type Page } from '@playwright/test'
import { db } from '~/db/client.server'
import { m } from '~/paraglide/messages'
import type { Locale } from '~/paraglide/runtime'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { E2E_STRIPE_ORIGIN } from './env'
import { repeatUntilRequested } from './hydration'
import { E2E_LOCALE } from './locales'
import { createStripeSubscription } from './stripe-customer'
import { sendStripeEvent } from './stripe-event'

const SUBSCRIPTION_WRITE_TIMEOUT_MS = 15_000
const CHECKOUT_SESSION_ID = /\/(?<checkoutSessionId>cs_test_\w+)/u
const CHECKOUT_SESSION_ID_TEMPLATE = '{CHECKOUT_SESSION_ID}'

export const findSubscription = async (referenceId: string) => {
  const [subscription] = await db.orm.public.Subscription.where({
    referenceId
  }).all()

  return subscription
}

export const startCheckout = async (
  page: Page,
  locale: Locale = E2E_LOCALE
) => {
  await repeatUntilRequested(
    async () => {
      await page
        .getByRole('button', {
          name: m.nav_upgrade_premium({}, { locale })
        })
        .click()
    },
    { page, urlPattern: /subscription\/upgrade/u }
  )

  await page.waitForURL(`${E2E_STRIPE_ORIGIN}/c/pay/**`)

  const checkoutSessionId = CHECKOUT_SESSION_ID.exec(
    new URL(page.url()).pathname
  )?.groups?.checkoutSessionId

  if (!checkoutSessionId) {
    throw new Error(`No Checkout Session in ${page.url()}`)
  }

  return getStripeClient().checkout.sessions.retrieve(checkoutSessionId, {
    expand: ['line_items']
  })
}

type ExpectedCheckoutSession = {
  referenceId: string
  priceId: string
  couponId: string | null
}

export const expectCheckoutSession = async (
  checkoutSession: Stripe.Checkout.Session,
  { referenceId, priceId, couponId }: ExpectedCheckoutSession
) => {
  const { stripeCustomerId } = await db.orm.public.User.whereUnique({
    id: referenceId
  })
    .select('stripeCustomerId')
    .firstOrThrow()

  expect(checkoutSession).toMatchObject({
    mode: 'subscription',
    status: 'open',
    client_reference_id: referenceId,
    customer: stripeCustomerId,
    line_items: { data: [{ price: { id: priceId }, quantity: 1 }] },
    discounts:
      couponId === null ? [] : [{ coupon: couponId, promotion_code: null }]
  })
}

export const completeCheckout = async (
  page: Page,
  checkoutSession: Stripe.Checkout.Session
) => {
  const { customer: customerId, success_url: successUrl } = checkoutSession
  const priceId = checkoutSession.line_items?.data[0]?.price?.id

  if (typeof customerId !== 'string' || !priceId || !successUrl) {
    throw new Error(`Checkout Session ${checkoutSession.id} is incomplete`)
  }

  const stripeSubscription = await createStripeSubscription({
    customerId,
    priceId,
    metadata: checkoutSession.metadata ?? {}
  })

  await sendStripeEvent('checkout.session.completed', {
    ...checkoutSession,
    status: 'complete',
    payment_status: 'paid',
    subscription: stripeSubscription.id
  })

  await page.goto(
    successUrl.replace(CHECKOUT_SESSION_ID_TEMPLATE, checkoutSession.id)
  )
}

export const expectActiveSubscription = async (referenceId: string) => {
  await expect
    .poll(
      async () => {
        const subscription = await findSubscription(referenceId)

        return subscription?.status ?? null
      },
      { timeout: SUBSCRIPTION_WRITE_TIMEOUT_MS }
    )
    .toBe('active')
}
