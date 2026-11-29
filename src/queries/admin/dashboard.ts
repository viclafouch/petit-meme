import { queryOptions } from '@tanstack/react-query'
import { PRIVATE_QUERY_META } from '~/constants/query'
import { TEN_MINUTES_MS } from '~/constants/time'
import {
  getAdminDashboardChart,
  getAdminDashboardTotals,
  listAdminRecentAudit,
  listAdminTrendingMemes,
  type DashboardPeriod
} from '~/server/admin/dashboard/dashboard.functions'

export const getAdminDashboardTotalsQueryOpts = () => {
  return queryOptions({
    queryKey: [...getAdminDashboardTotalsQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return getAdminDashboardTotals()
    },
    staleTime: TEN_MINUTES_MS
  })
}

getAdminDashboardTotalsQueryOpts.all = ['admin-dashboard-totals'] as const

export const getAdminDashboardChartQueryOpts = (period: DashboardPeriod) => {
  return queryOptions({
    queryKey: [...getAdminDashboardChartQueryOpts.all, period],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return getAdminDashboardChart({ data: period })
    },
    staleTime: TEN_MINUTES_MS
  })
}

getAdminDashboardChartQueryOpts.all = ['admin-chart-data'] as const

export const listAdminRecentAuditQueryOpts = () => {
  return queryOptions({
    queryKey: [...listAdminRecentAuditQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return listAdminRecentAudit()
    },
    staleTime: TEN_MINUTES_MS
  })
}

listAdminRecentAuditQueryOpts.all = ['admin-recent-audit'] as const

export const listAdminTrendingMemesQueryOpts = () => {
  return queryOptions({
    queryKey: [...listAdminTrendingMemesQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return listAdminTrendingMemes()
    },
    staleTime: TEN_MINUTES_MS
  })
}

listAdminTrendingMemesQueryOpts.all = ['admin-trending-memes'] as const
