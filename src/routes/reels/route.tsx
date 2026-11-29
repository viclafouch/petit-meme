import { createFileRoute } from '@tanstack/react-router'
import { buildPageSeo } from '~/lib/seo/meta'
import {
  getBreadcrumbJsonLd,
  renderJsonLdScripts
} from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import { listReelsQueryOpts } from '~/queries/meme'
import { warmUserQueries } from '~/queries/user'
import { ReelsPage } from './-components/reels-page'

export const Route = createFileRoute('/reels')({
  component: ReelsPage,
  loader: async ({ context }) => {
    warmUserQueries(context)

    await context.queryClient.infiniteQuery(listReelsQueryOpts())

    return {
      jsonLd: getBreadcrumbJsonLd([
        { name: m.seo_reels_title(), pathname: '/reels' }
      ])
    }
  },
  scripts: renderJsonLdScripts,
  head: () => {
    return buildPageSeo({
      ogType: 'reels',
      title: m.seo_reels_title(),
      description: m.meme_seo_library_description(),
      pathname: '/reels'
    })
  }
})
