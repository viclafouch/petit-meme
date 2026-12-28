import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url'
import { createClientOnlyFn } from '@tanstack/react-start'
import { HLS_MIME_TYPE, PLAYABLE_BUNNY_STATUSES } from '~/constants/bunny'
import { COARSE_POINTER_QUERY } from '~/constants/media-query'
import { matchIsDataSaverOn } from '~/lib/data-saver'
import { type HlsPlayer, hlsPlayerByVideo, loadHls } from '~/lib/hls'
import {
  forgetRenditions,
  openOnChosenRendition,
  publishRenditions,
  readVideoRenditions
} from '~/lib/video-rendition'

const MEDIA_ERROR_RECOVERY_INTERVAL_MS = 5_000

const MAX_DEVICE_PIXEL_RATIO = 1.5

const BUFFER_CONFIG_BY_BUFFERING = {
  preload: { maxBufferLength: 3, maxMaxBufferLength: 3 },
  play: { maxBufferLength: 30, maxMaxBufferLength: 60 }
} as const satisfies Record<
  string,
  { maxBufferLength: number; maxMaxBufferLength: number }
>

/*
 * WORKAROUND(https://crbug.com/576472301): Chrome on Android keeps the last 10 to 30 ms of a Video unloaded as it pauses, and plays them when the next Video starts.
 * A paused Video plays silence instead, which clears them: 100 ms is enough on a Pixel 9.
 * The report is about YouTube. Chrome 159 fixes it behind AAudioVariableSizedCallbacks, a flag off by default. Delete this delay once the flag is on.
 */
const ANDROID_STALE_SOUND_FLUSH_MS = 150

const unloadingByVideo = new WeakMap<HTMLVideoElement, Promise<void>>()

export type VideoBuffering = keyof typeof BUFFER_CONFIG_BY_BUFFERING

const bufferingByVideo = new WeakMap<HTMLVideoElement, VideoBuffering>()

let lastBandwidthEstimate: number | null = null

export const matchIsVideoPlayable = (bunnyStatus: number) => {
  return PLAYABLE_BUNNY_STATUSES.includes(bunnyStatus)
}

export const resolveLatestBunnyStatus = (
  polledStatus: number | undefined,
  loadedStatus: number
) => {
  return Math.max(polledStatus ?? loadedStatus, loadedStatus)
}

const readPlaylist = async (playlistUrl: string) => {
  const response = await fetch(playlistUrl)

  return response.text()
}

export const warmVideoStream = createClientOnlyFn((videoSrc: string) => {
  if (matchIsDataSaverOn() || window.matchMedia(COARSE_POINTER_QUERY).matches) {
    return
  }

  void Promise.allSettled([readPlaylist(videoSrc)])
})

type AttachHlsSourceParams = {
  video: HTMLVideoElement
  videoSrc: string
  onFatalError: () => void
}

type AttachSourceParams = AttachHlsSourceParams & {
  signal: AbortSignal
}

const attachNativeHlsSource = ({
  video,
  videoSrc,
  onFatalError,
  signal
}: AttachSourceParams) => {
  video.addEventListener('error', onFatalError, { once: true, signal })
  video.src = videoSrc
}

const matchIsBufferedAhead = (
  { buffered, currentTime }: HTMLVideoElement,
  seconds: number
) => {
  return Array.from({ length: buffered.length }).some((_, range) => {
    return (
      buffered.start(range) <= currentTime &&
      currentTime + seconds < buffered.end(range)
    )
  })
}

const nudgePlayheadFrozenInBuffer = (
  video: HTMLVideoElement,
  nudgeOffset: number
) => {
  if (!video.paused && matchIsBufferedAhead(video, nudgeOffset)) {
    video.currentTime += nudgeOffset
  }
}

type StartHlsPlayerParams = AttachSourceParams & {
  Hls: NonNullable<Awaited<ReturnType<typeof loadHls>>>
}

const PRELOADS_LOADING_ON_PLAY = new Set(['none', 'metadata'])

const matchIsLoadingOnPlay = (video: HTMLVideoElement) => {
  return (
    video.paused &&
    !bufferingByVideo.has(video) &&
    PRELOADS_LOADING_ON_PLAY.has(video.getAttribute('preload') ?? '')
  )
}

const recordBandwidthEstimate = (hls: HlsPlayer) => {
  if (Number.isFinite(hls.bandwidthEstimate)) {
    lastBandwidthEstimate = hls.bandwidthEstimate
  }
}

const destroyHlsPlayer = (video: HTMLVideoElement, hls: HlsPlayer) => {
  recordBandwidthEstimate(hls)
  hlsPlayerByVideo.delete(video)
  hls.destroy()
  forgetRenditions(video)
}

const startHlsPlayer = ({
  Hls,
  video,
  videoSrc,
  onFatalError,
  signal
}: StartHlsPlayerParams) => {
  const isLoadingOnPlay = matchIsLoadingOnPlay(video)
  const hls = new Hls({
    workerPath: hlsWorkerUrl,
    autoStartLoad: !isLoadingOnPlay,
    capLevelToPlayerSize: true,
    maxDevicePixelRatio: MAX_DEVICE_PIXEL_RATIO,
    ...(lastBandwidthEstimate === null
      ? {}
      : { abrEwmaDefaultEstimate: lastBandwidthEstimate }),
    ...BUFFER_CONFIG_BY_BUFFERING[bufferingByVideo.get(video) ?? 'play']
  })
  let lastMediaErrorRecoveryAt = Number.NEGATIVE_INFINITY

  hlsPlayerByVideo.set(video, hls)
  hls.on(Hls.Events.FRAG_LOADED, () => {
    recordBandwidthEstimate(hls)
  })
  hls.on(Hls.Events.MANIFEST_PARSED, () => {
    publishRenditions(video, hls, openOnChosenRendition(hls))
  })
  hls.on(Hls.Events.LEVEL_SWITCHED, () => {
    publishRenditions(video, hls, readVideoRenditions(video).chosen)
  })

  const failPlayback = () => {
    destroyHlsPlayer(video, hls)
    onFatalError()
  }

  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (signal.aborted) {
      return
    }

    if (!data.fatal) {
      if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) {
        nudgePlayheadFrozenInBuffer(video, hls.config.nudgeOffset)
      }

      return
    }

    const now = Date.now()
    const canRecoverMediaError =
      data.type === Hls.ErrorTypes.MEDIA_ERROR &&
      now - lastMediaErrorRecoveryAt >= MEDIA_ERROR_RECOVERY_INTERVAL_MS

    if (!canRecoverMediaError) {
      failPlayback()

      return
    }

    lastMediaErrorRecoveryAt = now
    hls.recoverMediaError()
  })

  if (isLoadingOnPlay) {
    video.addEventListener(
      'play',
      () => {
        hls.startLoad()
      },
      { once: true, signal }
    )
  }

  hls.loadSource(videoSrc)
  hls.attachMedia(video)
}

const attachSource = async (params: AttachSourceParams) => {
  const [Hls] = await Promise.all([
    loadHls(),
    unloadingByVideo.get(params.video)
  ])

  if (params.signal.aborted) {
    return
  }

  if (Hls?.isSupported()) {
    try {
      startHlsPlayer({ ...params, Hls })
    } catch {
      params.onFatalError()
    }

    return
  }

  if (params.video.canPlayType(HLS_MIME_TYPE) !== '') {
    attachNativeHlsSource(params)

    return
  }

  params.onFatalError()
}

const unloadOnceSoundIsFlushed = async (video: HTMLVideoElement) => {
  video.pause()
  hlsPlayerByVideo.get(video)?.stopLoad()

  if (video.readyState !== HTMLMediaElement.HAVE_NOTHING) {
    await new Promise((resolve) => {
      window.setTimeout(resolve, ANDROID_STALE_SOUND_FLUSH_MS)
    })
  }

  const hls = hlsPlayerByVideo.get(video)

  if (hls) {
    destroyHlsPlayer(video, hls)
  }

  video.removeAttribute('src')
  video.load()
}

export const attachHlsSource = createClientOnlyFn(
  (params: AttachHlsSourceParams) => {
    const abortController = new AbortController()

    void attachSource({ ...params, signal: abortController.signal })

    return () => {
      abortController.abort()
      unloadingByVideo.set(params.video, unloadOnceSoundIsFlushed(params.video))
    }
  }
)

export const setVideoBuffering = (
  video: HTMLVideoElement,
  buffering: VideoBuffering
) => {
  bufferingByVideo.set(video, buffering)
  video.preload = buffering === 'play' ? 'auto' : 'metadata'

  const hls = hlsPlayerByVideo.get(video)

  if (hls) {
    Object.assign(hls.config, BUFFER_CONFIG_BY_BUFFERING[buffering])
  }
}

const FULLY_BUFFERED_MARGIN_SECONDS = 0.25

const MIN_BUFFER_AHEAD_SECONDS = 10

export const matchIsVideoBuffered = ({
  buffered,
  currentTime,
  duration
}: HTMLVideoElement) => {
  if (buffered.length === 0 || !Number.isFinite(duration)) {
    return false
  }

  const bufferedEnd = buffered.end(buffered.length - 1)

  return (
    bufferedEnd >= duration - FULLY_BUFFERED_MARGIN_SECONDS ||
    bufferedEnd - currentTime >= MIN_BUFFER_AHEAD_SECONDS
  )
}

export const seekVideoOnceReady = (video: HTMLVideoElement, time: number) => {
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
    video.currentTime = time

    return
  }

  video.addEventListener(
    'loadedmetadata',
    () => {
      video.currentTime = time
    },
    { once: true }
  )
}

export const stopVideo = (video: HTMLVideoElement) => {
  video.pause()
  video.currentTime = 0
}
