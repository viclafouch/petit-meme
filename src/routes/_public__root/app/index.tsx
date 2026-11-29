import { createFileRoute } from '@tanstack/react-router'
import { buildPageSeo, withLinks } from '~/lib/seo/meta'
import {
  getBreadcrumbJsonLd,
  renderJsonLdScripts
} from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import { AppPage } from './-components/app-page'
import appPageCss from './-components/app-page.css?url'

export const Route = createFileRoute('/_public__root/app/')({
  staticData: { auroraScene: 'app' },
  component: AppPage,
  loader: () => {
    return {
      jsonLd: getBreadcrumbJsonLd([
        { name: m.app_page_title(), pathname: '/app' }
      ])
    }
  },
  scripts: renderJsonLdScripts,
  head: () => {
    return withLinks(
      buildPageSeo({
        ogType: 'app',
        title: m.app_page_title(),
        description: m.app_page_description(),
        pathname: '/app',
        keywords: m.seo_app_keywords()
      }),
      { rel: 'stylesheet', href: appPageCss }
    )
  }
})
