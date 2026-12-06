import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { MemeFullData } from '~/constants/meme'
import { useChangeEffect } from '~/hooks/use-change-effect'
import { resolveLatestBunnyStatus } from '~/lib/video'
import {
  getAdminVideoStatusQueryOpts,
  invalidateAdminMemesOverview
} from '~/queries/admin/meme'
import { resolveMemeVideoPhase } from '~/routes/admin/library/-lib/meme-video'

const VIDEO_STATUS_POLL_INTERVAL_MS = 3000

const STALLED_VIDEO_STATUS_POLL_INTERVAL_MS = 30_000

const POLLS_BEFORE_STALLED = 100

export const useMemeVideoStatus = (video: MemeFullData['video']) => {
  const queryClient = useQueryClient()
  const isInitiallyEncoding =
    resolveMemeVideoPhase(video.bunnyStatus) === 'encoding'

  const statusQuery = useQuery({
    ...getAdminVideoStatusQueryOpts(video.id),
    enabled: isInitiallyEncoding,
    refetchInterval: ({ state }) => {
      if (
        state.data !== undefined &&
        resolveMemeVideoPhase(state.data.status) !== 'encoding'
      ) {
        return false
      }

      return state.dataUpdateCount < POLLS_BEFORE_STALLED
        ? VIDEO_STATUS_POLL_INTERVAL_MS
        : STALLED_VIDEO_STATUS_POLL_INTERVAL_MS
    }
  })

  const bunnyStatus = resolveLatestBunnyStatus(
    statusQuery.data?.status,
    video.bunnyStatus
  )
  const phase = resolveMemeVideoPhase(bunnyStatus)

  useChangeEffect(phase, (nextPhase, previousPhase) => {
    if (previousPhase === 'encoding' && nextPhase !== 'encoding') {
      void invalidateAdminMemesOverview(queryClient, { refetchType: 'none' })
    }
  })

  return { bunnyStatus, phase }
}

export type MemeVideoStatus = ReturnType<typeof useMemeVideoStatus>
