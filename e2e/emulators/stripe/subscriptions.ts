import { http } from 'msw/http'
import type { Stripe } from 'stripe'
import { HTTP_STATUS } from '~/constants/http'
import { STRIPE_OUTAGE_CUSTOMER_ID } from '../../constants'
import { answerStripeCall, readPathParam } from './call'
import { nowInSeconds } from './clock'
import {
  invalidRequest,
  missingParam,
  notEmulated,
  StripeEmulatorError
} from './errors'
import {
  type FormFields,
  matchIsWithinRange,
  mergeMetadata,
  readBoolean,
  readFieldsList,
  readInteger,
  readRangeFilter,
  readRequiredString,
  readString,
  refuseUnhandledParams
} from './form'
import { buildId } from './ids'
import { toList } from './list'
import {
  findCustomer,
  findPrice,
  findProductName,
  findSubscription,
  type StripeState
} from './state'
import {
  toCancellationDetails,
  toPaidInvoice,
  toSubscription
} from './subscription-objects'

const ENDED_STATUSES = new Set<Stripe.Subscription.Status>([
  'canceled',
  'incomplete_expired'
])

const NO_PAYMENT_METHOD_MESSAGE =
  'This customer has no attached payment source or default payment method. Please consider adding a default payment method.'

const getPaymentMethodId = (
  paymentMethod: string | Stripe.PaymentMethod | null
) => {
  return typeof paymentMethod === 'string' || paymentMethod === null
    ? paymentMethod
    : paymentMethod.id
}

const matchHasSubscriptionStatus = (
  status: Stripe.Subscription.Status,
  filter: string | undefined
) => {
  switch (filter) {
    case undefined: {
      return status !== 'canceled'
    }

    case 'all': {
      return true
    }

    case 'ended': {
      return ENDED_STATUSES.has(status)
    }

    default: {
      return status === filter
    }
  }
}

const readSubscriptionPrice = (state: StripeState, fields: FormFields) => {
  const [item, ...otherItems] = readFieldsList(fields, 'items')

  if (item === undefined) {
    throw missingParam('items')
  }

  if (otherItems.length > 0) {
    throw notEmulated('does not create a subscription of several items')
  }

  refuseUnhandledParams(
    item,
    ['price', 'quantity'],
    'the items[0] of POST /v1/subscriptions'
  )
  const price = findPrice(
    state,
    readRequiredString(item, 'price'),
    'items[0][price]'
  )

  if (price.recurring === null) {
    throw invalidRequest(
      'The price specified is set to `type=one_time` but this field only accepts prices with `type=recurring`.',
      'items[0][price]'
    )
  }

  return { price, quantity: readInteger(item, 'quantity') ?? 1 }
}

const readPayingMethodId = (
  state: StripeState,
  customer: Stripe.Customer,
  defaultPaymentMethod: string | null
) => {
  const paymentMethodId =
    defaultPaymentMethod ??
    getPaymentMethodId(customer.invoice_settings.default_payment_method)

  if (paymentMethodId === null) {
    throw new StripeEmulatorError(HTTP_STATUS.BAD_REQUEST, {
      type: 'invalid_request_error',
      code: 'resource_missing',
      message: NO_PAYMENT_METHOD_MESSAGE
    })
  }

  if (state.paymentMethods.get(paymentMethodId)?.customer !== customer.id) {
    throw invalidRequest(
      `The customer does not have a payment method with the ID ${paymentMethodId}. The payment method must be attached to the customer.`,
      'default_payment_method'
    )
  }

  return paymentMethodId
}

const createSubscription = (state: StripeState) => {
  return http.post(
    '/v1/subscriptions',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        ['customer', 'items', 'default_payment_method', 'metadata'],
        'POST /v1/subscriptions'
      )
      const customer = findCustomer(
        state,
        readRequiredString(fields, 'customer'),
        'customer'
      )
      const { price, quantity } = readSubscriptionPrice(state, fields)
      const defaultPaymentMethod =
        readString(fields, 'default_payment_method') ?? null
      readPayingMethodId(state, customer, defaultPaymentMethod)
      const invoiceId = buildId('in_1')
      const subscription = toSubscription({
        customer,
        price,
        quantity,
        defaultPaymentMethod,
        metadata: mergeMetadata({}, fields),
        latestInvoiceId: invoiceId
      })
      const invoice = toPaidInvoice({
        invoiceId,
        customer,
        subscription,
        productName: findProductName(state, price)
      })
      state.subscriptions.set(subscription.id, subscription)
      state.invoices.set(invoice.id, invoice)
      state.customers.set(customer.id, {
        ...customer,
        currency: subscription.currency,
        next_invoice_sequence: (customer.next_invoice_sequence ?? 1) + 1
      })

      return subscription
    })
  )
}

const listSubscriptions = (state: StripeState) => {
  return http.get(
    '/v1/subscriptions',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        ['customer', 'status', 'limit', 'starting_after'],
        'GET /v1/subscriptions'
      )
      const customerId = readString(fields, 'customer')

      if (customerId === STRIPE_OUTAGE_CUSTOMER_ID) {
        throw new StripeEmulatorError(HTTP_STATUS.INTERNAL_SERVER_ERROR, {
          type: 'api_error',
          message: 'An unknown error occurred'
        })
      }

      const status = readString(fields, 'status')
      const subscriptions = [...state.subscriptions.values()].filter(
        (subscription) => {
          return (
            (customerId === undefined ||
              subscription.customer === customerId) &&
            matchHasSubscriptionStatus(subscription.status, status)
          )
        }
      )

      return toList({
        items: subscriptions,
        fields,
        url: '/v1/subscriptions',
        objectName: 'subscription'
      })
    })
  )
}

const retrieveSubscription = (state: StripeState) => {
  return http.get(
    '/v1/subscriptions/:subscriptionId',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(fields, [], 'GET /v1/subscriptions/:id')

      return findSubscription(state, readPathParam(params, 'subscriptionId'))
    })
  )
}

const toCancellationUpdate = (
  subscription: Stripe.Subscription,
  isCancelAtPeriodEnd: boolean
) => {
  return {
    cancel_at_period_end: isCancelAtPeriodEnd,
    cancel_at: isCancelAtPeriodEnd
      ? (subscription.items.data[0]?.current_period_end ?? null)
      : null,
    canceled_at: isCancelAtPeriodEnd ? nowInSeconds() : null,
    cancellation_details: toCancellationDetails(
      isCancelAtPeriodEnd ? 'cancellation_requested' : null
    )
  } satisfies Partial<Stripe.Subscription>
}

const updateSubscription = (state: StripeState) => {
  return http.post(
    '/v1/subscriptions/:subscriptionId',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(
        fields,
        ['cancel_at_period_end', 'metadata'],
        'POST /v1/subscriptions/:id'
      )
      const subscription = findSubscription(
        state,
        readPathParam(params, 'subscriptionId')
      )
      const isCancelAtPeriodEnd = readBoolean(fields, 'cancel_at_period_end')

      if (
        isCancelAtPeriodEnd !== undefined &&
        subscription.status === 'canceled'
      ) {
        throw invalidRequest(
          'A canceled subscription can only update its cancellation_details and metadata.',
          'cancel_at_period_end'
        )
      }

      const updated = {
        ...subscription,
        ...(isCancelAtPeriodEnd === undefined
          ? {}
          : toCancellationUpdate(subscription, isCancelAtPeriodEnd)),
        metadata: mergeMetadata(subscription.metadata, fields)
      } satisfies Stripe.Subscription
      state.subscriptions.set(updated.id, updated)

      return updated
    })
  )
}

const listInvoices = (state: StripeState) => {
  return http.get(
    '/v1/invoices',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        ['customer', 'status', 'created', 'limit', 'starting_after'],
        'GET /v1/invoices'
      )
      const customerId = readString(fields, 'customer')
      const status = readString(fields, 'status')
      const created = readRangeFilter(fields, 'created')
      const invoices = [...state.invoices.values()].filter((invoice) => {
        return (
          (customerId === undefined || invoice.customer === customerId) &&
          (status === undefined || invoice.status === status) &&
          matchIsWithinRange(invoice.created, created)
        )
      })

      return toList({
        items: invoices,
        fields,
        url: '/v1/invoices',
        objectName: 'invoice'
      })
    })
  )
}

const listEvents = (state: StripeState) => {
  return http.get(
    '/v1/events',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        ['type', 'created', 'limit', 'starting_after'],
        'GET /v1/events'
      )
      const type = readString(fields, 'type')

      if (type !== 'customer.deleted') {
        throw notEmulated(
          `records only customer.deleted events, not ${type ?? 'every type'}`
        )
      }

      const created = readRangeFilter(fields, 'created')
      const events = [...state.events.values()].filter((event) => {
        return matchIsWithinRange(event.created, created)
      })

      return toList({
        items: events,
        fields,
        url: '/v1/events',
        objectName: 'event'
      })
    })
  )
}

export const buildSubscriptionHandlers = (state: StripeState) => {
  return [
    createSubscription(state),
    listSubscriptions(state),
    retrieveSubscription(state),
    updateSubscription(state),
    listInvoices(state),
    listEvents(state)
  ]
}
