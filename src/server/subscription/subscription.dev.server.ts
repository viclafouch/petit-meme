import { createServerOnlyFn } from '@tanstack/react-start'
import type { SessionUser } from '~/helpers/role'
import { readPremiumOverride } from '~/lib/premium-override'
import {
  findPremiumSubscription,
  matchCanTakeWelcomeOffer,
  matchIsUserPremium as matchIsSubscribedUserPremium,
  premiumSubscriptionFilter
} from './subscription.server'

export {
  findPremiumSubscription,
  matchCanTakeWelcomeOffer,
  premiumSubscriptionFilter
}

export const matchIsUserPremium = createServerOnlyFn(
  async (user: SessionUser) => {
    const premiumOverride = readPremiumOverride()

    if (premiumOverride) {
      return premiumOverride === 'premium'
    }

    return matchIsSubscribedUserPremium(user)
  }
)
