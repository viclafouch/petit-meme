import { http } from 'msw/http'
import type { Stripe } from 'stripe'
import { answerStripeCall, readPathParam } from './call'
import { toCheckoutSession, toLineItem } from './checkout-objects'
import {
  matchIsTestCardToken,
  toCardPaymentMethod,
  toPortalSession
} from './customer-objects'
import { invalidRequest, notEmulated, resourceMissing } from './errors'
import {
  type FormFields,
  mergeMetadata,
  readExpand,
  readFields,
  readFieldsList,
  readInteger,
  readRequiredString,
  readString,
  refuseUnhandledParams
} from './form'
import {
  findCoupon,
  findCustomer,
  findPrice,
  findProductName,
  type StripeState
} from './state'

const CHECKOUT_SESSION_FIELDS = [
  'mode',
  'customer',
  'customer_email',
  'customer_update',
  'locale',
  'success_url',
  'cancel_url',
  'line_items',
  'discounts',
  'client_reference_id',
  'subscription_data',
  'metadata'
]

const retrievePrice = (state: StripeState) => {
  return http.get(
    '/v1/prices/:priceId',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(fields, [], 'GET /v1/prices/:id')

      return findPrice(state, readPathParam(params, 'priceId'))
    })
  )
}

const retrieveCoupon = (state: StripeState) => {
  return http.get(
    '/v1/coupons/:couponId',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(fields, [], 'GET /v1/coupons/:id')

      return findCoupon(state, readPathParam(params, 'couponId'))
    })
  )
}

const attachPaymentMethod = (state: StripeState) => {
  return http.post(
    '/v1/payment_methods/:paymentMethodId/attach',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(
        fields,
        ['customer'],
        'POST /v1/payment_methods/:id/attach'
      )
      const paymentMethodId = readPathParam(params, 'paymentMethodId')
      const customer = findCustomer(
        state,
        readRequiredString(fields, 'customer'),
        'customer'
      )
      const paymentMethod = matchIsTestCardToken(paymentMethodId)
        ? toCardPaymentMethod(paymentMethodId, customer.id)
        : state.paymentMethods.get(paymentMethodId)

      if (paymentMethod === undefined) {
        throw resourceMissing('PaymentMethod', paymentMethodId)
      }

      if (
        paymentMethod.customer !== null &&
        paymentMethod.customer !== customer.id
      ) {
        throw invalidRequest(
          'The payment method you provided has already been attached to a customer.'
        )
      }

      const attached = { ...paymentMethod, customer: customer.id }
      state.paymentMethods.set(attached.id, attached)

      return attached
    })
  )
}

const readCheckoutCustomer = (state: StripeState, fields: FormFields) => {
  const customerId = readString(fields, 'customer')
  const customer =
    customerId === undefined
      ? null
      : findCustomer(state, customerId, 'customer')

  if (customer === null && fields.customer_update !== undefined) {
    throw invalidRequest(
      '`customer_update` can only be used with `customer`.',
      'customer_update'
    )
  }

  refuseUnhandledParams(
    readFields(fields, 'customer_update') ?? {},
    ['name', 'address'],
    'the customer_update of POST /v1/checkout/sessions'
  )

  return customer
}

const readCheckoutLineItems = (state: StripeState, fields: FormFields) => {
  const lineItems = readFieldsList(fields, 'line_items').map(
    (lineItem, index) => {
      const param = `line_items[${index}]`
      refuseUnhandledParams(
        lineItem,
        ['price', 'quantity'],
        `the ${param} of POST /v1/checkout/sessions`
      )
      const price = findPrice(
        state,
        readRequiredString(lineItem, 'price'),
        `${param}[price]`
      )

      return toLineItem({
        price,
        quantity: readInteger(lineItem, 'quantity') ?? 1,
        productName: findProductName(state, price)
      })
    }
  )
  const hasRecurringPrice = lineItems.some(({ price }) => {
    return price !== null && price.recurring !== null
  })

  if (!hasRecurringPrice) {
    throw invalidRequest(
      'You must provide at least one recurring price in `subscription` mode when using prices.',
      'line_items'
    )
  }

  return lineItems
}

const readCheckoutCoupon = (state: StripeState, fields: FormFields) => {
  const [discount, ...otherDiscounts] = readFieldsList(fields, 'discounts')

  if (discount === undefined) {
    return null
  }

  if (otherDiscounts.length > 0) {
    throw invalidRequest('You may only specify one discount.', 'discounts')
  }

  refuseUnhandledParams(
    discount,
    ['coupon'],
    'the discounts of POST /v1/checkout/sessions'
  )

  return findCoupon(
    state,
    readRequiredString(discount, 'coupon'),
    'discounts[0][coupon]'
  )
}

const createCheckoutSession = (state: StripeState) => {
  return http.post(
    '/v1/checkout/sessions',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        CHECKOUT_SESSION_FIELDS,
        'POST /v1/checkout/sessions'
      )
      const mode = readRequiredString(fields, 'mode')

      if (mode !== 'subscription') {
        throw notEmulated(`does not open Checkout in ${mode} mode`)
      }

      const subscriptionData = readFields(fields, 'subscription_data') ?? {}
      refuseUnhandledParams(
        subscriptionData,
        ['metadata'],
        'the subscription_data of POST /v1/checkout/sessions'
      )
      mergeMetadata({}, subscriptionData)
      const customer = readCheckoutCustomer(state, fields)
      const lineItems = readCheckoutLineItems(state, fields)
      const session = toCheckoutSession({
        customer,
        customerEmail:
          customer === null
            ? (readString(fields, 'customer_email') ?? null)
            : null,
        clientReferenceId: readString(fields, 'client_reference_id') ?? null,
        locale: readString(fields, 'locale') ?? null,
        metadata: mergeMetadata({}, fields),
        successUrl: readString(fields, 'success_url') ?? null,
        cancelUrl: readString(fields, 'cancel_url') ?? null,
        coupon: readCheckoutCoupon(state, fields),
        lineItems
      })
      state.checkoutSessions.set(session.id, {
        session,
        lineItems: {
          object: 'list',
          data: lineItems,
          has_more: false,
          url: `/v1/checkout/sessions/${session.id}/line_items`
        }
      })

      return session
    })
  )
}

const retrieveCheckoutSession = (state: StripeState) => {
  return http.get(
    '/v1/checkout/sessions/:sessionId',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(fields, ['expand'], 'GET /v1/checkout/sessions/:id')
      const expand = readExpand(fields, ['line_items'], 'a Checkout Session')
      const sessionId = readPathParam(params, 'sessionId')
      const stored = state.checkoutSessions.get(sessionId)

      if (stored === undefined) {
        throw resourceMissing('checkout.session', sessionId)
      }

      if (!expand.has('line_items')) {
        return stored.session
      }

      return {
        ...stored.session,
        line_items: stored.lineItems
      } satisfies Stripe.Checkout.Session
    })
  )
}

const readAfterExpiration = (fields: FormFields) => {
  const afterExpiration = readFields(fields, 'after_expiration')

  if (afterExpiration === undefined) {
    return null
  }

  refuseUnhandledParams(
    afterExpiration,
    ['type'],
    'the after_expiration of POST /v1/billing_portal/sessions'
  )
  const type = readRequiredString(afterExpiration, 'type')

  if (type !== 'customer_login') {
    throw invalidRequest(
      `Invalid after_expiration[type]: must be customer_login`,
      'after_expiration[type]'
    )
  }

  return { type, customer_login: { expires_at: null } }
}

const createPortalSession = (state: StripeState) => {
  return http.post(
    '/v1/billing_portal/sessions',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        ['customer', 'return_url', 'locale', 'after_expiration'],
        'POST /v1/billing_portal/sessions'
      )
      const portalSession = toPortalSession({
        customer: findCustomer(
          state,
          readRequiredString(fields, 'customer'),
          'customer'
        ),
        returnUrl: readString(fields, 'return_url') ?? null,
        locale: readString(fields, 'locale') ?? null,
        afterExpiration: readAfterExpiration(fields),
        configuration: state.portalConfigurationId
      })
      state.portalSessions.set(portalSession.id, portalSession)

      return portalSession
    })
  )
}

export const buildCheckoutHandlers = (state: StripeState) => {
  return [
    retrievePrice(state),
    retrieveCoupon(state),
    attachPaymentMethod(state),
    createCheckoutSession(state),
    retrieveCheckoutSession(state),
    createPortalSession(state)
  ]
}
