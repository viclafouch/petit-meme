import type { QueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import {
  LOCALE_BANNER_DISMISSAL,
  OFFER_BANNER_DISMISSAL
} from '~/constants/banner'
import { isBannerDismissed } from '~/lib/banner-dismissal'
import { getLocaleSuggestion } from '~/lib/locale-suggestion'
import { captureWithFeature } from '~/lib/sentry'
import { getLocale } from '~/paraglide/runtime'
import { listCategoriesQueryOpts } from '~/queries/category'
import { getWelcomeOfferEligibilityQueryOpts } from '~/queries/subscription'
import { warmUserQueries } from '~/queries/user'
import { PublicLayout } from './-components/public-layout'

const matchIsOfferBannerShown = async (queryClient: QueryClient) => {
  if (isBannerDismissed(OFFER_BANNER_DISMISSAL)) {
    return false
  }

  try {
    return await queryClient.query({
      ...getWelcomeOfferEligibilityQueryOpts(),
      staleTime: 'static'
    })
  } catch (error) {
    captureWithFeature(error, 'welcome-offer')

    return false
  }
}

export const Route = createFileRoute('/_public__root')({
  loader: async ({ context }) => {
    warmUserQueries(context)

    const [isOfferBannerShown] = await Promise.all([
      matchIsOfferBannerShown(context.queryClient),
      context.queryClient.query({
        ...listCategoriesQueryOpts(getLocale()),
        staleTime: 'static'
      })
    ])

    return {
      _suggestedLocale: isBannerDismissed(LOCALE_BANNER_DISMISSAL)
        ? null
        : getLocaleSuggestion(),
      _isOfferBannerShown: isOfferBannerShown
    }
  },
  component: PublicLayout
})
