import { http } from 'msw/http'
import type { Stripe } from 'stripe'
import { answerStripeCall, readPathParam } from './call'
import { nowInSeconds } from './clock'
import {
  toCustomer,
  toCustomerDeletedEvent,
  toDeletedCustomer
} from './customer-objects'
import { resourceMissing } from './errors'
import {
  mergeMetadata,
  readRequiredString,
  readString,
  readStringList,
  refuseUnhandledParams
} from './form'
import { toList, toSearchResult } from './list'
import { matchIsSearchResult, parseSearchQuery } from './search'
import { findCustomer, listLiveCustomers, type StripeState } from './state'
import { toCancellationDetails } from './subscription-objects'

const CUSTOMER_FIELDS = ['email', 'name', 'metadata', 'preferred_locales']

const searchCustomers = (state: StripeState) => {
  return http.get(
    '/v1/customers/search',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        ['query', 'limit', 'page'],
        'GET /v1/customers/search'
      )
      const clauses = parseSearchQuery(readRequiredString(fields, 'query'))
      const customers = listLiveCustomers(state).filter((customer) => {
        return matchIsSearchResult(customer, clauses)
      })

      return toSearchResult({
        items: customers,
        fields,
        url: '/v1/customers/search'
      })
    })
  )
}

const listCustomers = (state: StripeState) => {
  return http.get(
    '/v1/customers',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(
        fields,
        ['email', 'limit', 'starting_after'],
        'GET /v1/customers'
      )
      const email = readString(fields, 'email')
      const customers = listLiveCustomers(state).filter((customer) => {
        return email === undefined || customer.email === email
      })

      return toList({
        items: customers,
        fields,
        url: '/v1/customers',
        objectName: 'customer'
      })
    })
  )
}

const createCustomer = (state: StripeState) => {
  return http.post(
    '/v1/customers',
    answerStripeCall(state, ({ fields }) => {
      refuseUnhandledParams(fields, CUSTOMER_FIELDS, 'POST /v1/customers')
      const customer = toCustomer({
        email: readString(fields, 'email') ?? null,
        name: readString(fields, 'name') ?? null,
        metadata: mergeMetadata({}, fields),
        preferredLocales: readStringList(fields, 'preferred_locales')
      })
      state.customers.set(customer.id, customer)

      return customer
    })
  )
}

const retrieveCustomer = (state: StripeState) => {
  return http.get(
    '/v1/customers/:customerId',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(fields, [], 'GET /v1/customers/:id')
      const customerId = readPathParam(params, 'customerId')
      const customer = state.customers.get(customerId)

      if (customer === undefined) {
        throw resourceMissing('customer', customerId)
      }

      return customer
    })
  )
}

const updateCustomer = (state: StripeState) => {
  return http.post(
    '/v1/customers/:customerId',
    answerStripeCall(state, ({ fields, params }) => {
      refuseUnhandledParams(fields, CUSTOMER_FIELDS, 'POST /v1/customers/:id')
      const customer = findCustomer(state, readPathParam(params, 'customerId'))
      const updated = {
        ...customer,
        email: readString(fields, 'email') ?? customer.email,
        name: readString(fields, 'name') ?? customer.name,
        metadata: mergeMetadata(customer.metadata, fields),
        preferred_locales:
          fields.preferred_locales === undefined
            ? customer.preferred_locales
            : readStringList(fields, 'preferred_locales')
      } satisfies Stripe.Customer
      state.customers.set(updated.id, updated)

      return updated
    })
  )
}

const cancelSubscriptionsOf = (state: StripeState, customerId: string) => {
  const now = nowInSeconds()

  for (const subscription of state.subscriptions.values()) {
    if (
      subscription.customer === customerId &&
      subscription.status !== 'canceled'
    ) {
      state.subscriptions.set(subscription.id, {
        ...subscription,
        status: 'canceled',
        canceled_at: now,
        ended_at: now,
        cancellation_details: toCancellationDetails('cancellation_requested')
      })
    }
  }
}

const deleteCustomer = (state: StripeState) => {
  return http.delete(
    '/v1/customers/:customerId',
    answerStripeCall(state, ({ fields, params, requestId }) => {
      refuseUnhandledParams(fields, [], 'DELETE /v1/customers/:id')
      const customer = findCustomer(state, readPathParam(params, 'customerId'))
      cancelSubscriptionsOf(state, customer.id)
      const deletedCustomer = toDeletedCustomer(customer)
      state.customers.set(customer.id, deletedCustomer)
      const event = toCustomerDeletedEvent(customer, requestId)
      state.events.set(event.id, event)

      return deletedCustomer
    })
  )
}

export const buildCustomerHandlers = (state: StripeState) => {
  return [
    searchCustomers(state),
    listCustomers(state),
    createCustomer(state),
    retrieveCustomer(state),
    updateCustomer(state),
    deleteCustomer(state)
  ]
}
