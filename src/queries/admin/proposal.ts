import { queryOptions } from '@tanstack/react-query'
import { PRIVATE_QUERY_META } from '~/constants/query'
import { FIVE_MINUTES_MS, TWO_MINUTES_MS } from '~/constants/time'
import type { MemeProposalStatus } from '~/db/generated/prisma/enums'
import {
  countAdminPendingProposals,
  listAdminProposals
} from '~/server/admin/proposal/proposal.functions'

export const listAdminProposalsQueryOpts = (
  statusFilter?: MemeProposalStatus
) => {
  return queryOptions({
    queryKey: [...listAdminProposalsQueryOpts.all, statusFilter],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return listAdminProposals({ data: statusFilter })
    },
    staleTime: TWO_MINUTES_MS
  })
}

listAdminProposalsQueryOpts.all = ['admin-proposals'] as const

export const countAdminPendingProposalsQueryOpts = () => {
  return queryOptions({
    queryKey: [...countAdminPendingProposalsQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return countAdminPendingProposals()
    },
    staleTime: FIVE_MINUTES_MS
  })
}

countAdminPendingProposalsQueryOpts.all = [
  'admin-pending-proposal-count'
] as const
