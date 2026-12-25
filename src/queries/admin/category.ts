import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { PRIVATE_QUERY_META } from '~/constants/query'
import { TWO_MINUTES_MS } from '~/constants/time'
import { listCategoriesQueryOpts } from '~/queries/category'
import { listAdminCategories } from '~/server/admin/category/category.functions'

export const listAdminCategoriesQueryOpts = () => {
  return queryOptions({
    queryKey: [...listAdminCategoriesQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return listAdminCategories()
    },
    staleTime: TWO_MINUTES_MS
  })
}

listAdminCategoriesQueryOpts.all = ['admin-categories-list'] as const

export const invalidateCategories = (queryClient: QueryClient) => {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: listAdminCategoriesQueryOpts.all
    }),
    queryClient.invalidateQueries({ queryKey: listCategoriesQueryOpts.all })
  ])
}
