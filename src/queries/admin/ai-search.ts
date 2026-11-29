import { queryOptions } from '@tanstack/react-query'
import { PRIVATE_QUERY_META } from '~/constants/query'
import { TWO_MINUTES_MS } from '~/constants/time'
import { listAdminAiSearchLogs } from '~/server/admin/ai-search/ai-search.functions'

export const listAdminAiSearchLogsQueryOpts = () => {
  return queryOptions({
    queryKey: [...listAdminAiSearchLogsQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return listAdminAiSearchLogs()
    },
    staleTime: TWO_MINUTES_MS
  })
}

listAdminAiSearchLogsQueryOpts.all = ['admin-ai-search-logs'] as const
