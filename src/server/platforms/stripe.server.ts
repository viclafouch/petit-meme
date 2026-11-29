import { Stripe } from 'stripe'
import { STRIPE_API_VERSION } from '~/constants/stripe'
import { SECOND } from '~/constants/time'
import { serverEnv } from '~/env/server.server'
import { toStripeHostOptions } from '~/helpers/service-origin'
import type {
  BillingInvoice,
  BillingSubscription
} from '~/helpers/subscription'

const STRIPE_CUSTOMER_LIST_MAX_ITEMS = 1000

let stripeClient: Stripe | null = null

export const getStripeClient = () => {
  const origin = serverEnv.STRIPE_API_ORIGIN

  stripeClient ??= new Stripe(serverEnv.STRIPE_SECRET_KEY, {
    apiVersion: STRIPE_API_VERSION,
    ...(origin === undefined ? {} : toStripeHostOptions(origin))
  })

  return stripeClient
}

export const fromUnixSeconds = (seconds: number) => {
  return new Date(seconds * SECOND)
}

export const fromNullableUnixSeconds = (seconds: number | null) => {
  return seconds === null ? null : fromUnixSeconds(seconds)
}

export const getExpandableId = (field: string | { id: string }) => {
  return typeof field === 'string' ? field : field.id
}

export const toBillingSubscription = (
  subscription: Stripe.Subscription
): BillingSubscription => {
  const [item] = subscription.items.data

  return {
    id: subscription.id,
    customerId: getExpandableId(subscription.customer),
    status: subscription.status,
    interval: item?.price.recurring?.interval ?? 'month',
    amountCents: (item?.price.unit_amount ?? 0) * (item?.quantity ?? 1),
    startedAt: fromUnixSeconds(subscription.start_date),
    canceledAt: fromNullableUnixSeconds(subscription.canceled_at),
    cancelAt: fromNullableUnixSeconds(subscription.cancel_at),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    endedAt: fromNullableUnixSeconds(subscription.ended_at),
    periodEnd: item ? fromUnixSeconds(item.current_period_end) : null
  }
}

export type StripePaidInvoice = Pick<
  Stripe.Invoice,
  | 'id'
  | 'customer'
  | 'customer_name'
  | 'customer_email'
  | 'parent'
  | 'status_transitions'
  | 'created'
  | 'amount_paid'
  | 'billing_reason'
>

export const toBillingInvoice = (
  invoice: StripePaidInvoice
): BillingInvoice => {
  const subscription = invoice.parent?.subscription_details?.subscription

  return {
    id: invoice.id,
    subscriptionId:
      subscription === undefined ? null : getExpandableId(subscription),
    paidAt: fromUnixSeconds(
      invoice.status_transitions.paid_at ?? invoice.created
    ),
    amountPaidCents: invoice.amount_paid,
    billingReason: invoice.billing_reason
  }
}

export const fetchCustomerBilling = async (customerId: string) => {
  const stripe = getStripeClient()
  const [subscriptions, invoices] = await Promise.all([
    stripe.subscriptions
      .list({ customer: customerId, status: 'all', limit: 100 })
      .autoPagingToArray({ limit: STRIPE_CUSTOMER_LIST_MAX_ITEMS }),
    stripe.invoices
      .list({ customer: customerId, status: 'paid', limit: 100 })
      .autoPagingToArray({ limit: STRIPE_CUSTOMER_LIST_MAX_ITEMS })
  ])

  return {
    subscriptions: subscriptions.map(toBillingSubscription),
    invoices: invoices.map(toBillingInvoice)
  }
}
