import React from 'react'
import { SECOND } from '~/constants/time'
import type { Meme } from '~/db/generated/prisma/client'
import { useEventListener } from '~/hooks/use-event-listener'
import { captureException } from '~/lib/sentry'
import { lowPriorityServerFnFetch } from '~/lib/server-fn-fetch'
import { recordMemeView } from '~/server/meme/meme.functions'

const MAX_TIMEUPDATE_DELTA_SECONDS = 1.1

type UseRegisterMemeViewParams = {
  memeId: Meme['id']
  video: HTMLVideoElement | null
  enabled?: boolean
  ratio?: number
  minMs?: number
  maxMs?: number
}

const matchIsEligible = (video: HTMLVideoElement) => {
  const isDocVisible = document.visibilityState === 'visible'
  const isPlaying = !video.paused && !video.ended

  return isDocVisible && isPlaying
}

type GetTresholdMsParams = {
  video: HTMLVideoElement
  ratio: number
  minMs: number
  maxMs: number
}

const getTresholdMs = ({ video, ratio, minMs, maxMs }: GetTresholdMsParams) => {
  const duration = Number.isFinite(video.duration) ? video.duration : 0
  const ratioMs = duration > 0 ? duration * SECOND * ratio : 0
  const raw = Math.max(minMs, ratioMs)

  return Math.min(maxMs, raw)
}

type ViewTracking = {
  memeId: Meme['id']
  isSent: boolean
  watchMs: number
  lastTime: number | null
}

const buildViewTracking = (memeId: Meme['id']): ViewTracking => {
  return { memeId, isSent: false, watchMs: 0, lastTime: null }
}

export const useRegisterMemeView = ({
  memeId,
  video,
  enabled = true,
  ratio = 0.3,
  minMs = 2500,
  maxMs = 12_000
}: UseRegisterMemeViewParams) => {
  const trackingRef = React.useRef(buildViewTracking(memeId))

  const getTracking = () => {
    if (trackingRef.current.memeId !== memeId) {
      trackingRef.current = buildViewTracking(memeId)
    }

    return trackingRef.current
  }

  const maybeSend = async (playingVideo: HTMLVideoElement) => {
    const tracking = getTracking()

    if (tracking.isSent) {
      return
    }

    const needed = getTresholdMs({ video: playingVideo, ratio, minMs, maxMs })

    if (tracking.watchMs < needed) {
      return
    }

    tracking.isSent = true

    try {
      await recordMemeView({
        data: {
          memeId,
          watchMs: Math.round(tracking.watchMs)
        },
        fetch: lowPriorityServerFnFetch
      })
    } catch (error) {
      captureException(error)
    }
  }

  const addWatchedTime = (playingVideo: HTMLVideoElement) => {
    const tracking = getTracking()

    if (!matchIsEligible(playingVideo)) {
      tracking.lastTime = playingVideo.currentTime

      return
    }

    const previousTime = tracking.lastTime
    const { currentTime } = playingVideo
    tracking.lastTime = currentTime

    if (previousTime === null) {
      return
    }

    const delta = currentTime - previousTime

    if (delta <= 0 || delta > MAX_TIMEUPDATE_DELTA_SECONDS) {
      return
    }

    tracking.watchMs += delta * SECOND

    void maybeSend(playingVideo)
  }

  const markPlaybackTime = (time: number | null) => {
    getTracking().lastTime = time
  }

  useEventListener({
    target: video,
    types: ['play', 'seeking'],
    isEnabled: enabled,
    onEvent: () => {
      markPlaybackTime(video?.currentTime ?? null)
    }
  })

  useEventListener({
    target: video,
    types: ['pause', 'ended'],
    isEnabled: enabled,
    onEvent: () => {
      markPlaybackTime(null)
    }
  })

  useEventListener({
    target: video,
    types: 'timeupdate',
    isEnabled: enabled,
    onEvent: () => {
      if (video) {
        addWatchedTime(video)
      }
    }
  })

  useEventListener({
    target: globalThis.document,
    types: 'visibilitychange',
    isEnabled: enabled && video !== null,
    onEvent: () => {
      if (video) {
        markPlaybackTime(
          document.visibilityState === 'visible' ? video.currentTime : null
        )
      }
    }
  })
}
