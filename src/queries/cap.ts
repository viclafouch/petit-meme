import { queryOptions } from '@tanstack/react-query'
import { PRIVATE_QUERY_META } from '~/constants/query'
import { MINUTE } from '~/constants/time'
import { getExportCapState } from '~/server/cap/cap.functions'

export const getExportCapQueryOpts = () => {
  return queryOptions({
    queryKey: [...getExportCapQueryOpts.all],
    meta: PRIVATE_QUERY_META,
    queryFn: () => {
      return getExportCapState()
    },
    staleTime: MINUTE
  })
}

getExportCapQueryOpts.all = ['export-cap'] as const
