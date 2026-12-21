import type { Stripe } from 'stripe'
import { ACCOUNT_CURRENCY, STRIPE_ORIGIN } from './account'
import { DAY_IN_SECONDS, nowInSeconds } from './clock'
import { buildId, buildRandomToken, ID_LENGTH } from './ids'

type ToLineItemParams = {
  price: Stripe.Price
  quantity: number
  productName: string
}

export const toLineItem = ({
  price,
  quantity,
  productName
}: ToLineItemParams) => {
  const amount = (price.unit_amount ?? 0) * quantity

  return {
    id: buildId('li_1'),
    object: 'item',
    adjustable_quantity: null,
    amount_discount: 0,
    amount_subtotal: amount,
    amount_tax: 0,
    amount_total: amount,
    currency: price.currency,
    description: productName,
    metadata: {},
    price,
    quantity
  } satisfies Stripe.LineItem
}

type ToCheckoutSessionParams = {
  customer: Stripe.Customer | null
  customerEmail: string | null
  clientReferenceId: string | null
  locale: Stripe.Checkout.Session.Locale | null
  metadata: Stripe.Metadata
  successUrl: string | null
  cancelUrl: string | null
  coupon: Stripe.Coupon | null
  lineItems: readonly Stripe.LineItem[]
}

const toSavedPaymentMethodOptions = (customer: Stripe.Customer | null) => {
  if (customer === null) {
    return null
  }

  return {
    allow_redisplay_filters: ['always'],
    payment_method_remove: 'disabled',
    payment_method_save: null
  } satisfies Stripe.Checkout.Session.SavedPaymentMethodOptions
}

export const toCheckoutSession = ({
  customer,
  customerEmail,
  clientReferenceId,
  locale,
  metadata,
  successUrl,
  cancelUrl,
  coupon,
  lineItems
}: ToCheckoutSessionParams) => {
  const id = `cs_test_${buildRandomToken(ID_LENGTH.checkoutSession)}`
  const created = nowInSeconds()
  const amount = lineItems.reduce((total, lineItem) => {
    return total + lineItem.amount_total
  }, 0)
  const discountAmount = Math.min(amount, coupon?.amount_off ?? 0)

  return {
    id,
    object: 'checkout.session',
    adaptive_pricing: { enabled: false },
    after_expiration: null,
    allow_promotion_codes: null,
    allowed_payment_method_types: null,
    amount_subtotal: amount,
    amount_total: amount - discountAmount,
    automatic_tax: {
      enabled: false,
      liability: null,
      provider: null,
      status: null
    },
    billing_address_collection: null,
    cancel_url: cancelUrl,
    client_reference_id: clientReferenceId,
    client_secret: null,
    collected_information: null,
    consent: null,
    consent_collection: null,
    created,
    currency: lineItems[0]?.currency ?? ACCOUNT_CURRENCY,
    currency_conversion: null,
    custom_fields: [],
    custom_text: {
      after_submit: null,
      shipping_address: null,
      submit: null,
      terms_of_service_acceptance: null
    },
    customer: customer?.id ?? null,
    customer_account: null,
    customer_creation: customer === null ? 'always' : null,
    customer_details: null,
    customer_email: customerEmail,
    discounts:
      coupon === null ? [] : [{ coupon: coupon.id, promotion_code: null }],
    expires_at: created + DAY_IN_SECONDS,
    integration_identifier: null,
    invoice: null,
    invoice_creation: null,
    livemode: false,
    locale,
    managed_payments: null,
    metadata,
    mode: 'subscription',
    origin_context: null,
    payment_intent: null,
    payment_link: null,
    payment_method_collection: 'always',
    payment_method_configuration_details: null,
    payment_method_options: {},
    payment_method_types: ['card'],
    payment_status: 'unpaid',
    permissions: null,
    recovered_from: null,
    saved_payment_method_options: toSavedPaymentMethodOptions(customer),
    setup_intent: null,
    shipping_address_collection: null,
    shipping_cost: null,
    shipping_options: [],
    status: 'open',
    submit_type: null,
    subscription: null,
    success_url: successUrl,
    total_details: {
      amount_discount: discountAmount,
      amount_shipping: 0,
      amount_tax: 0
    },
    ui_mode: 'hosted_page',
    url: `${STRIPE_ORIGIN}/c/pay/${id}`,
    wallet_options: null
  } satisfies Stripe.Checkout.Session
}
