import type { Stripe } from 'stripe'
import { buildCatalog, getProductId } from './catalog'
import { resourceMissing, type StripeErrorObject } from './errors'
import { buildId } from './ids'

export type StripeAnswerBody = { object: string } | { error: StripeErrorObject }

export type StripeAnswer = {
  status: number
  body: StripeAnswerBody
}

type StoredCheckoutSession = {
  session: Stripe.Checkout.Session
  lineItems: Stripe.ApiList<Stripe.LineItem>
}

export const createStripeState = () => {
  return {
    ...buildCatalog(),
    customers: new Map<string, Stripe.Customer | Stripe.DeletedCustomer>(),
    paymentMethods: new Map<string, Stripe.PaymentMethod>(),
    checkoutSessions: new Map<string, StoredCheckoutSession>(),
    subscriptions: new Map<string, Stripe.Subscription>(),
    invoices: new Map<string, Stripe.Invoice>(),
    portalSessions: new Map<string, Stripe.BillingPortal.Session>(),
    events: new Map<string, Stripe.CustomerDeletedEvent>(),
    answersByIdempotencyKey: new Map<string, StripeAnswer>(),
    portalConfigurationId: buildId('bpc_1')
  }
}

export type StripeState = ReturnType<typeof createStripeState>

export const findCustomer = (
  state: StripeState,
  customerId: string,
  param = 'id'
) => {
  const customer = state.customers.get(customerId)

  if (customer === undefined || customer.deleted) {
    throw resourceMissing('customer', customerId, param)
  }

  return customer
}

export const findPrice = (
  state: StripeState,
  priceId: string,
  param = 'id'
) => {
  const price = state.prices.get(priceId)

  if (price === undefined) {
    throw resourceMissing('price', priceId, param)
  }

  return price
}

export const findCoupon = (
  state: StripeState,
  couponId: string,
  param = 'id'
) => {
  const coupon = state.coupons.get(couponId)

  if (coupon === undefined) {
    throw resourceMissing('coupon', couponId, param)
  }

  return coupon
}

export const findSubscription = (
  state: StripeState,
  subscriptionId: string
) => {
  const subscription = state.subscriptions.get(subscriptionId)

  if (subscription === undefined) {
    throw resourceMissing('subscription', subscriptionId)
  }

  return subscription
}

export const findProductName = (state: StripeState, price: Stripe.Price) => {
  const productId = getProductId(price)

  return state.products.get(productId)?.name ?? productId
}

export const listLiveCustomers = (state: StripeState) => {
  return [...state.customers.values()].filter(
    (customer): customer is Stripe.Customer => {
      return !customer.deleted
    }
  )
}
