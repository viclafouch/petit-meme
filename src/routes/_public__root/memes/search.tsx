import { createFileRoute } from '@tanstack/react-router'
import { MEMES_SEARCH_SCHEMA } from '~/constants/meme'
import { buildSeo } from '~/lib/seo/meta'
import { m } from '~/paraglide/messages'
import { listMemesQueryOpts, listTrendingMemesQueryOpts } from '~/queries/meme'
import { SearchPage } from './-components/search-page'

export const Route = createFileRoute('/_public__root/memes/search')({
  staticData: { auroraScene: 'library' },
  validateSearch: MEMES_SEARCH_SCHEMA.pick({ query: true }),
  loaderDeps: ({ search }) => {
    return { query: search.query }
  },
  loader: async ({ context, deps, cause }) => {
    if (cause === 'stay') {
      return
    }

    await Promise.allSettled([
      deps.query
        ? context.queryClient.query({
            ...listMemesQueryOpts({ query: deps.query }),
            staleTime: 'static'
          })
        : context.queryClient.query({
            ...listTrendingMemesQueryOpts(),
            staleTime: 'static'
          })
    ])
  },
  head: () => {
    return buildSeo({
      title: m.search_label(),
      description: m.manifest_shortcut_search_description(),
      pathname: '/memes/search',
      noindex: true
    })
  },
  component: SearchPage
})
