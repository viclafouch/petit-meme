import { createFileRoute } from '@tanstack/react-router'
import { buildPageSeo } from '~/lib/seo/meta'
import {
  getBreadcrumbJsonLd,
  renderJsonLdScripts
} from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'
import { markdownMiddleware } from '~/server/seo/markdown.middleware'
import { FaqPage } from './-components/faq-page'
import { listFaqItems } from './-server/faq.functions'

export const Route = createFileRoute('/_public__root/_default/faq/')({
  server: { middleware: [markdownMiddleware] },
  component: FaqPage,
  staleTime: Infinity,
  preloadStaleTime: Infinity,
  loaderDeps: () => {
    return { locale: getLocale() }
  },
  loader: async ({ deps }) => {
    return {
      faqItems: await listFaqItems({ data: { locale: deps.locale } }),
      jsonLd: getBreadcrumbJsonLd([{ name: m.faq_title(), pathname: '/faq' }])
    }
  },
  scripts: renderJsonLdScripts,
  head: () => {
    return buildPageSeo({
      ogType: 'faq',
      title: m.seo_faq_title(),
      description: m.seo_faq_description(),
      pathname: '/faq',
      markdownPathname: '/faq'
    })
  }
})
