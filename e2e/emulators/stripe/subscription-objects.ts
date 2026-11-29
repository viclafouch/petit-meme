import { Stripe } from 'stripe'
import { ACCOUNT_COUNTRY, ACCOUNT_NAME } from './account'
import { formatAmount, getProductId, getRecurring, toPlan } from './catalog'
import { addBillingInterval, nowInSeconds } from './clock'
import { buildId, ID_LENGTH } from './ids'

const INVOICE_NUMBER_DIGITS = 4

export type ToSubscriptionParams = {
  customer: Stripe.Customer
  price: Stripe.Price
  quantity: number
  defaultPaymentMethod: string | null
  metadata: Stripe.Metadata
  latestInvoiceId: string
}

type ToSubscriptionItemParams = {
  price: Stripe.Price
  quantity: number
  subscriptionId: string
  periodStart: number
}

const toSubscriptionItem = ({
  price,
  quantity,
  subscriptionId,
  periodStart
}: ToSubscriptionItemParams) => {
  return {
    id: buildId('si', ID_LENGTH.short),
    object: 'subscription_item',
    billing_thresholds: null,
    created: periodStart,
    current_period_end: addBillingInterval(periodStart, getRecurring(price)),
    current_period_start: periodStart,
    current_trial: null,
    discounts: [],
    metadata: {},
    plan: toPlan(price),
    price,
    quantity,
    subscription: subscriptionId,
    tax_rates: []
  } satisfies Stripe.SubscriptionItem
}

export const toCancellationDetails = (
  reason: Stripe.Subscription.CancellationDetails.Reason | null
) => {
  return {
    comment: null,
    feedback: null,
    feedback_option: null,
    reason
  } satisfies Stripe.Subscription.CancellationDetails
}

export const toSubscription = ({
  customer,
  price,
  quantity,
  defaultPaymentMethod,
  metadata,
  latestInvoiceId
}: ToSubscriptionParams) => {
  const id = buildId('sub_1')
  const created = nowInSeconds()

  return {
    id,
    object: 'subscription',
    application: null,
    application_fee_percent: null,
    automatic_tax: { disabled_reason: null, enabled: false, liability: null },
    billing_cycle_anchor: created,
    billing_cycle_anchor_config: null,
    billing_mode: {
      flexible: { proration_discounts: 'included' },
      type: 'flexible',
      updated_at: created
    },
    billing_schedules: [],
    billing_thresholds: null,
    cancel_at: null,
    cancel_at_period_end: false,
    canceled_at: null,
    cancellation_details: toCancellationDetails(null),
    collection_method: 'charge_automatically',
    created,
    currency: price.currency,
    customer: customer.id,
    customer_account: null,
    days_until_due: null,
    default_payment_method: defaultPaymentMethod,
    default_source: null,
    default_tax_rates: [],
    description: null,
    discounts: [],
    ended_at: null,
    invoice_settings: {
      account_tax_ids: null,
      custom_fields: null,
      description: null,
      footer: null,
      issuer: { type: 'self' }
    },
    items: {
      object: 'list',
      data: [
        toSubscriptionItem({
          price,
          quantity,
          subscriptionId: id,
          periodStart: created
        })
      ],
      has_more: false,
      url: `/v1/subscription_items?subscription=${id}`
    },
    latest_invoice: latestInvoiceId,
    livemode: false,
    managed_payments: null,
    metadata,
    next_pending_invoice_item_invoice: null,
    on_behalf_of: null,
    pause_collection: null,
    payment_settings: {
      payment_method_options: null,
      payment_method_types: null,
      save_default_payment_method: 'off'
    },
    pending_invoice_item_interval: null,
    pending_setup_intent: null,
    pending_update: null,
    schedule: null,
    start_date: created,
    status: 'active',
    test_clock: null,
    transfer_data: null,
    trial_end: null,
    trial_settings: {
      end_behavior: {
        billing_cycle_anchor: null,
        missing_payment_method: 'create_invoice'
      }
    },
    trial_start: null
  } satisfies Stripe.Subscription
}

type ToInvoiceLineItemParams = {
  invoiceId: string
  subscription: Stripe.Subscription
  item: Stripe.SubscriptionItem
  productName: string
}

const describeInvoiceLine = (
  { price, quantity = 1 }: Stripe.SubscriptionItem,
  productName: string
) => {
  const unitPrice = formatAmount(price.unit_amount ?? 0, price.currency)

  return `${quantity} × ${productName} (at ${unitPrice} / ${getRecurring(price).interval})`
}

const toInvoiceLineItem = ({
  invoiceId,
  subscription,
  item,
  productName
}: ToInvoiceLineItemParams) => {
  const { price, quantity = 1 } = item
  const amount = (price.unit_amount ?? 0) * quantity

  return {
    id: buildId('il_1'),
    object: 'line_item',
    amount,
    currency: price.currency,
    description: describeInvoiceLine(item, productName),
    discount_amounts: [],
    discountable: true,
    discounts: [],
    invoice: invoiceId,
    livemode: false,
    metadata: {},
    parent: {
      invoice_item_details: null,
      subscription_item_details: {
        invoice_item: null,
        proration: false,
        proration_details: { credited_items: null },
        subscription: subscription.id,
        subscription_item: item.id
      },
      type: 'subscription_item_details'
    },
    period: { start: item.current_period_start, end: item.current_period_end },
    pretax_credit_amounts: [],
    pricing: {
      price_details: { price: price.id, product: getProductId(price) },
      type: 'price_details',
      unit_amount_decimal: price.unit_amount_decimal
    },
    quantity,
    quantity_decimal: Stripe.Decimal.from(quantity),
    subscription: subscription.id,
    subtotal: amount,
    taxes: []
  } satisfies Stripe.InvoiceLineItem
}

type ToPaidInvoiceParams = {
  invoiceId: string
  customer: Stripe.Customer
  subscription: Stripe.Subscription
  productName: string
}

const toInvoiceNumber = ({
  invoice_prefix: prefix,
  next_invoice_sequence: sequence = 1
}: Stripe.Customer) => {
  return `${prefix ?? 'E2E'}-${String(sequence).padStart(INVOICE_NUMBER_DIGITS, '0')}`
}

export const toPaidInvoice = ({
  invoiceId,
  customer,
  subscription,
  productName
}: ToPaidInvoiceParams) => {
  const lines = subscription.items.data.map((item) => {
    return toInvoiceLineItem({ invoiceId, subscription, item, productName })
  })
  const total = lines.reduce((sum, line) => {
    return sum + line.amount
  }, 0)
  const { created, currency } = subscription

  return {
    id: invoiceId,
    object: 'invoice',
    account_country: ACCOUNT_COUNTRY,
    account_name: ACCOUNT_NAME,
    account_tax_ids: null,
    amount_due: total,
    amount_overpaid: 0,
    amount_paid: total,
    amount_remaining: 0,
    amount_shipping: 0,
    application: null,
    attempt_count: 1,
    attempted: true,
    auto_advance: false,
    automatic_tax: {
      disabled_reason: null,
      enabled: false,
      liability: null,
      provider: null,
      status: null
    },
    automatically_finalizes_at: null,
    billing_reason: 'subscription_create',
    collection_method: 'charge_automatically',
    created,
    currency,
    custom_fields: null,
    customer: customer.id,
    customer_account: null,
    customer_address: null,
    customer_email: customer.email,
    customer_name: customer.name ?? null,
    customer_phone: null,
    customer_shipping: null,
    customer_tax_exempt: 'none',
    default_payment_method: null,
    default_source: null,
    default_tax_rates: [],
    description: null,
    discounts: [],
    due_date: null,
    effective_at: created,
    ending_balance: 0,
    footer: null,
    from_invoice: null,
    issuer: { type: 'self' },
    last_finalization_error: null,
    latest_revision: null,
    lines: {
      object: 'list',
      data: lines,
      has_more: false,
      url: `/v1/invoices/${invoiceId}/lines`
    },
    livemode: false,
    metadata: {},
    next_payment_attempt: null,
    number: toInvoiceNumber(customer),
    on_behalf_of: null,
    parent: {
      quote_details: null,
      subscription_details: {
        metadata: subscription.metadata,
        subscription: subscription.id
      },
      type: 'subscription_details'
    },
    payment_settings: {
      default_mandate: null,
      payment_method_options: null,
      payment_method_types: null
    },
    period_end: created,
    period_start: created,
    post_payment_credit_notes_amount: 0,
    pre_payment_credit_notes_amount: 0,
    receipt_number: null,
    rendering: null,
    shipping_cost: null,
    shipping_details: null,
    starting_balance: 0,
    statement_descriptor: null,
    status: 'paid',
    status_transitions: {
      finalized_at: created,
      marked_uncollectible_at: null,
      paid_at: created,
      voided_at: null
    },
    subtotal: total,
    subtotal_excluding_tax: total,
    test_clock: null,
    total,
    total_discount_amounts: [],
    total_excluding_tax: total,
    total_pretax_credit_amounts: [],
    total_taxes: [],
    webhooks_delivered_at: created
  } satisfies Stripe.Invoice
}
