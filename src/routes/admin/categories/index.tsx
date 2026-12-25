import { createFileRoute } from '@tanstack/react-router'
import { buildAdminPageHead } from '~/lib/seo/meta'
import { listAdminCategoriesQueryOpts } from '~/queries/admin/category'
import { CategoriesPage } from '~/routes/admin/categories/-components/categories-page'

export const Route = createFileRoute('/admin/categories/')({
  component: CategoriesPage,
  loader: async ({ context }) => {
    await context.queryClient.query({
      ...listAdminCategoriesQueryOpts(),
      staleTime: 'static'
    })

    return { crumb: 'Catégories' }
  },
  head: () => {
    return buildAdminPageHead('Catégories')
  }
})
