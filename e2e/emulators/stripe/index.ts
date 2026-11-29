import type { Emulator } from '../emulator'
import { STRIPE_ORIGIN } from './account'
import { buildCheckoutHandlers } from './checkout'
import { buildCustomerHandlers } from './customers'
import { buildHostedPageHandlers } from './pages'
import { createStripeState } from './state'
import { buildSubscriptionHandlers } from './subscriptions'

export const buildStripeEmulator = (): Emulator => {
  const state = createStripeState()

  return {
    name: 'Stripe',
    origin: STRIPE_ORIGIN,
    handlers: [
      ...buildCustomerHandlers(state),
      ...buildCheckoutHandlers(state),
      ...buildSubscriptionHandlers(state),
      ...buildHostedPageHandlers(state)
    ]
  }
}
