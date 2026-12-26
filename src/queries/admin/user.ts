import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { PRIVATE_QUERY_META } from '~/constants/query'
import { FIVE_MINUTES_MS, MINUTE } from '~/constants/time'
import type { User } from '~/db/generated/prisma/client'
import { getAdminUserSubscriptionHistory } from '~/server/admin/user/user-subscription.functions'
import {
  getAdminUser,
  listAdminUserActivity,
  listAdminUsers,
  type AdminUserActivityFilters
} from '~/server/admin/user/user.functions'

export const listAdminUsersQueryOpts = () => {
  return queryOptions({
    queryKey: [...listAdminUsersQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return listAdminUsers()
    },
    staleTime: FIVE_MINUTES_MS
  })
}

listAdminUsersQueryOpts.all = ['admin-users-list'] as const

export const getAdminUserQueryOpts = (userId: User['id']) => {
  return queryOptions({
    queryKey: [...getAdminUserQueryOpts.all, userId],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return getAdminUser({ data: userId })
    },
    staleTime: MINUTE
  })
}

getAdminUserQueryOpts.all = ['admin-user-detail'] as const

export const getAdminUserSubscriptionHistoryQueryOpts = (
  userId: User['id']
) => {
  return queryOptions({
    queryKey: [...getAdminUserSubscriptionHistoryQueryOpts.all, userId],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return getAdminUserSubscriptionHistory({ data: userId })
    },
    staleTime: FIVE_MINUTES_MS
  })
}

getAdminUserSubscriptionHistoryQueryOpts.all = [
  'admin-user-subscription-history'
] as const

export const listAdminUserActivityQueryOpts = (
  filters: AdminUserActivityFilters
) => {
  return queryOptions({
    queryKey: [...listAdminUserActivityQueryOpts.all, filters],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return listAdminUserActivity({ data: filters })
    },
    placeholderData: keepPreviousData,
    staleTime: MINUTE
  })
}

listAdminUserActivityQueryOpts.all = ['admin-user-activity'] as const
