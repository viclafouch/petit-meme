import { createFileRoute } from '@tanstack/react-router'
import { buildPageSeo } from '~/lib/seo/meta'
import { renderJsonLdScripts } from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import { getPremiumSubscriptionQueryOpts } from '~/queries/subscription'
import { PricingPage } from './-components/pricing-page'
import { getPricingJsonLd } from './-lib/pricing-json-ld'

export const Route = createFileRoute('/_public__root/_default/pricing/')({
  component: PricingPage,
  loader: async ({ context }) => {
    await context.queryClient.query({
      ...getPremiumSubscriptionQueryOpts(),
      staleTime: 'static'
    })

    return { jsonLd: getPricingJsonLd() }
  },
  scripts: renderJsonLdScripts,
  head: () => {
    return buildPageSeo({
      ogType: 'pricing',
      title: m.seo_pricing_title(),
      description: m.seo_pricing_description(),
      pathname: '/pricing',
      keywords: m.seo_pricing_keywords()
    })
  }
})
