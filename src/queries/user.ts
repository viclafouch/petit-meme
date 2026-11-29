import type { QueryClient } from '@tanstack/react-query'
import type { SessionUser } from '~/helpers/role'
import { listBookmarkIdsQueryOpts } from '~/queries/bookmark'
import { getPremiumSubscriptionQueryOpts } from '~/queries/subscription'

type WarmUserQueriesParams = {
  queryClient: QueryClient
  user: SessionUser | null
}

export const warmUserQueries = ({
  queryClient,
  user
}: WarmUserQueriesParams) => {
  if (!user) {
    return
  }

  void Promise.allSettled([
    queryClient.query({ ...listBookmarkIdsQueryOpts(), staleTime: 'static' }),
    queryClient.query({
      ...getPremiumSubscriptionQueryOpts(),
      staleTime: 'static'
    })
  ])
}
