import type { Stripe } from 'stripe'
import { EMULATED_API_VERSION, STRIPE_ORIGIN } from './account'
import { nowInSeconds } from './clock'
import { buildId, buildRandomToken, ID_LENGTH } from './ids'

type ToCustomerParams = {
  email: string | null
  name: string | null
  metadata: Stripe.Metadata
  preferredLocales: string[]
}

export const toCustomer = ({
  email,
  name,
  metadata,
  preferredLocales
}: ToCustomerParams) => {
  return {
    id: buildId('cus', ID_LENGTH.short),
    object: 'customer',
    address: null,
    balance: 0,
    created: nowInSeconds(),
    currency: null,
    customer_account: null,
    default_source: null,
    delinquent: false,
    description: null,
    discount: null,
    email,
    invoice_prefix: buildRandomToken(ID_LENGTH.invoicePrefix).toUpperCase(),
    invoice_settings: {
      custom_fields: null,
      default_payment_method: null,
      footer: null,
      rendering_options: null
    },
    livemode: false,
    metadata,
    name,
    next_invoice_sequence: 1,
    phone: null,
    preferred_locales: preferredLocales,
    shipping: null,
    tax_exempt: 'none',
    test_clock: null
  } satisfies Stripe.Customer
}

export const toDeletedCustomer = ({ id }: Stripe.Customer) => {
  return {
    id,
    object: 'customer',
    deleted: true
  } satisfies Stripe.DeletedCustomer
}

const TEST_CARD_EXPIRY_MONTH = 12

const TEST_CARDS = {
  pm_card_visa: { brand: 'visa', last4: '4242', fingerprint: 'e2eVisa4242' }
} as const

type TestCardToken = keyof typeof TEST_CARDS

export const matchIsTestCardToken = (id: string): id is TestCardToken => {
  return Object.hasOwn(TEST_CARDS, id)
}

export const toCardPaymentMethod = (
  token: TestCardToken,
  customerId: string
) => {
  const { brand, last4, fingerprint } = TEST_CARDS[token]

  return {
    id: buildId('pm_1'),
    object: 'payment_method',
    allow_redisplay: 'unspecified',
    billing_details: {
      address: null,
      email: null,
      name: null,
      phone: null,
      tax_id: null
    },
    card: {
      brand,
      checks: {
        address_line1_check: null,
        address_postal_code_check: null,
        cvc_check: 'pass'
      },
      country: 'US',
      display_brand: brand,
      exp_month: TEST_CARD_EXPIRY_MONTH,
      exp_year: new Date().getUTCFullYear() + 1,
      fingerprint,
      funding: 'credit',
      generated_from: null,
      last4,
      networks: { available: [brand], preferred: null },
      regulated_status: 'unregulated',
      three_d_secure_usage: { supported: true },
      wallet: null
    },
    created: nowInSeconds(),
    customer: customerId,
    customer_account: null,
    livemode: false,
    metadata: {},
    type: 'card'
  } satisfies Stripe.PaymentMethod
}

type ToPortalSessionParams = {
  customer: Stripe.Customer
  returnUrl: string | null
  locale: Stripe.BillingPortal.Session.Locale | null
  afterExpiration: Stripe.BillingPortal.Session.AfterExpiration | null
  configuration: string
}

export const toPortalSession = ({
  customer,
  returnUrl,
  locale,
  afterExpiration,
  configuration
}: ToPortalSessionParams) => {
  const id = buildId('bps_1')

  return {
    id,
    object: 'billing_portal.session',
    after_expiration: afterExpiration,
    configuration,
    created: nowInSeconds(),
    customer: customer.id,
    customer_account: null,
    flow: null,
    livemode: false,
    locale,
    on_behalf_of: null,
    return_url: returnUrl,
    url: `${STRIPE_ORIGIN}/p/session/${id}`
  } satisfies Stripe.BillingPortal.Session
}

export const toCustomerDeletedEvent = (
  customer: Stripe.Customer,
  requestId: string
) => {
  return {
    id: buildId('evt_1'),
    object: 'event',
    api_version: EMULATED_API_VERSION,
    created: nowInSeconds(),
    data: { object: customer },
    livemode: false,
    pending_webhooks: 0,
    request: { id: requestId, idempotency_key: null },
    type: 'customer.deleted'
  } satisfies Stripe.CustomerDeletedEvent
}
