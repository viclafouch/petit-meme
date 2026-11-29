import { createFileRoute } from '@tanstack/react-router'
import { buildAdminPageHead } from '~/lib/seo/meta'
import { listAdminAiSearchLogsQueryOpts } from '~/queries/admin/ai-search'
import { AiSearchPage } from '~/routes/admin/ai-search/-components/ai-search-page'

export const Route = createFileRoute('/admin/ai-search/')({
  component: AiSearchPage,
  loader: async ({ context }) => {
    await context.queryClient.query({
      ...listAdminAiSearchLogsQueryOpts(),
      staleTime: 'static'
    })

    return { crumb: 'Recherche IA' }
  },
  head: () => {
    return buildAdminPageHead('Recherche IA')
  }
})
