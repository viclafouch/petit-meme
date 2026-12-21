import { useQuery } from '@tanstack/react-query'
import { useIsPremium } from '~/components/premium/use-is-premium'
import { getWelcomeOfferEligibilityQueryOpts } from '~/queries/subscription'

export const useWelcomeOffer = () => {
  const isPremium = useIsPremium()
  const eligibilityQuery = useQuery(getWelcomeOfferEligibilityQueryOpts())

  return !isPremium && eligibilityQuery.data === true
}
