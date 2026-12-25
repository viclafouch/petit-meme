import { describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import {
  invalidateCategories,
  listAdminCategoriesQueryOpts
} from '~/queries/admin/category'
import { listCategoriesQueryOpts } from '~/queries/category'

vi.mock(import('~/server/admin/category/category.functions'), () => {
  return {}
})

vi.mock(import('~/server/category/category.functions'), () => {
  return {}
})

describe('invalidateCategories', () => {
  it('should refresh the administration and both public lists', async () => {
    const queryClient = new QueryClient()
    const queryKeys = [
      listAdminCategoriesQueryOpts().queryKey,
      listCategoriesQueryOpts('fr').queryKey,
      listCategoriesQueryOpts('en').queryKey
    ]

    for (const queryKey of queryKeys) {
      queryClient.setQueryData(queryKey, [])
    }

    await invalidateCategories(queryClient)

    expect(
      queryKeys.map((queryKey) => {
        return queryClient.getQueryState(queryKey)?.isInvalidated
      })
    ).toStrictEqual([true, true, true])
  })
})
