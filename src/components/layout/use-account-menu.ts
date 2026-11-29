import { useQuery } from '@tanstack/react-query'
import { useSignOut } from '~/components/auth/use-sign-out'
import { useIsPremium } from '~/components/premium/use-is-premium'
import { useStripeCheckout } from '~/components/premium/use-stripe-checkout'
import { countBookmarksQueryOpts } from '~/queries/bookmark'
import { getPremiumSubscriptionQueryOpts } from '~/queries/subscription'

export const useAccountMenu = () => {
  const { goToBillingPortal } = useStripeCheckout()
  const { signOut } = useSignOut()
  const bookmarkCountQuery = useQuery(countBookmarksQueryOpts())
  const premiumSubscriptionQuery = useQuery(getPremiumSubscriptionQueryOpts())
  const isPremium = useIsPremium()

  return {
    bookmarkCount: bookmarkCountQuery.data,
    hasSubscription: Boolean(premiumSubscriptionQuery.data),
    isPremium,
    goToBillingPortal,
    signOut
  }
}
