import { createFileRoute } from '@tanstack/react-router'
import { FREE_CAPS } from '~/helpers/cap'
import { buildPageSeo } from '~/lib/seo/meta'
import { renderJsonLdScripts } from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import {
  getPremiumSubscriptionQueryOpts,
  getWelcomeOfferEligibilityQueryOpts
} from '~/queries/subscription'
import { PricingPage } from './-components/pricing-page'
import { getPricingJsonLd } from './-lib/pricing-json-ld'

export const Route = createFileRoute('/_public__root/_default/pricing/')({
  staticData: { auroraScene: 'app' },
  component: PricingPage,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.query({
        ...getPremiumSubscriptionQueryOpts(),
        staleTime: 'static'
      }),
      context.queryClient.query({
        ...getWelcomeOfferEligibilityQueryOpts(),
        staleTime: 'static'
      })
    ])

    return { jsonLd: getPricingJsonLd() }
  },
  scripts: renderJsonLdScripts,
  head: () => {
    return buildPageSeo({
      ogType: 'pricing',
      title: m.seo_pricing_title(),
      description: m.seo_pricing_description({ cap: FREE_CAPS.export }),
      pathname: '/pricing',
      keywords: m.seo_pricing_keywords()
    })
  }
})
