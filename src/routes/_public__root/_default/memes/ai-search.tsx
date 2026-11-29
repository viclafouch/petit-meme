import { createFileRoute } from '@tanstack/react-router'
import { buildPageSeo } from '~/lib/seo/meta'
import {
  getBreadcrumbJsonLd,
  renderJsonLdScripts
} from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import { AiSearchPage } from '~/routes/_public__root/_default/memes/-components/ai-search-page'

export const Route = createFileRoute('/_public__root/_default/memes/ai-search')(
  {
    component: AiSearchPage,
    loader: () => {
      return {
        jsonLd: getBreadcrumbJsonLd([
          { name: m.ai_search_seo_title(), pathname: '/memes/ai-search' }
        ])
      }
    },
    scripts: renderJsonLdScripts,
    head: () => {
      return buildPageSeo({
        ogType: 'ai-search',
        title: m.ai_search_seo_title(),
        description: m.ai_search_seo_description(),
        pathname: '/memes/ai-search',
        keywords: m.ai_search_seo_keywords()
      })
    }
  }
)
