import { preloadModule } from 'react-dom'
import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url'
import { createClientOnlyFn } from '@tanstack/react-start'
import { HLS_MIME_TYPE, PLAYABLE_BUNNY_STATUSES } from '~/constants/bunny'
import { COARSE_POINTER_QUERY } from '~/constants/media-query'
import { AUTO_RENDITION, type RenditionChoice } from '~/constants/video'
import {
  pickRenditionLevel,
  resolveRenditionResolution
} from '~/helpers/video-rendition'
import { matchIsDataSaverOn } from '~/lib/data-saver'

const MEDIA_ERROR_RECOVERY_INTERVAL_MS = 5_000

const MAX_DEVICE_PIXEL_RATIO = 1.5

const HLS_AUTO_LEVEL = -1

const CHOSEN_RESOLUTION_STORAGE_KEY = 'meme-video-resolution'

const RENDITIONS_CHANGE_EVENT = 'renditionschange'

const BUFFER_CONFIG_BY_BUFFERING = {
  preload: { maxBufferLength: 3, maxMaxBufferLength: 3 },
  play: { maxBufferLength: 30, maxMaxBufferLength: 60 }
} as const satisfies Record<
  string,
  { maxBufferLength: number; maxMaxBufferLength: number }
>

export type VideoBuffering = keyof typeof BUFFER_CONFIG_BY_BUFFERING

type HlsPlayer = InstanceType<NonNullable<Awaited<ReturnType<typeof loadHls>>>>

const hlsPlayerByVideo = new WeakMap<HTMLVideoElement, HlsPlayer>()

const bufferingByVideo = new WeakMap<HTMLVideoElement, VideoBuffering>()

let lastBandwidthEstimate: number | null = null

type VideoRenditions = {
  resolutions: number[]
  chosen: RenditionChoice
  playingResolution: number | null
}

const NO_RENDITIONS: VideoRenditions = {
  resolutions: [],
  chosen: AUTO_RENDITION,
  playingResolution: null
}

const renditionsByVideo = new WeakMap<HTMLVideoElement, VideoRenditions>()

export const matchIsVideoPlayable = (bunnyStatus: number) => {
  return PLAYABLE_BUNNY_STATUSES.includes(bunnyStatus)
}

export const resolveLatestBunnyStatus = (
  polledStatus: number | undefined,
  loadedStatus: number
) => {
  return Math.max(polledStatus ?? loadedStatus, loadedStatus)
}

const loadHls = async () => {
  try {
    const { default: Hls } = await import('hls.js/light')

    return Hls
  } catch {
    return null
  }
}

export const downloadHls = createClientOnlyFn(() => {
  if (HLS_CHUNK_URL !== '') {
    preloadModule(HLS_CHUNK_URL)
  }
})

export const preloadHls = createClientOnlyFn(() => {
  void loadHls()
})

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

const readChosenResolution = () => {
  try {
    const storedResolution = sessionStorage.getItem(
      CHOSEN_RESOLUTION_STORAGE_KEY
    )

    return storedResolution === null ? null : Number(storedResolution)
  } catch {
    return null
  }
}

const rememberRenditionChoice = (choice: RenditionChoice) => {
  try {
    if (choice === AUTO_RENDITION) {
      sessionStorage.removeItem(CHOSEN_RESOLUTION_STORAGE_KEY)
    } else {
      sessionStorage.setItem(CHOSEN_RESOLUTION_STORAGE_KEY, String(choice))
    }

    return true
  } catch {
    return false
  }
}

const readLevelResolutions = (hls: HlsPlayer) => {
  return hls.levels.map(resolveRenditionResolution)
}

const publishRenditions = (
  video: HTMLVideoElement,
  hls: HlsPlayer,
  chosen: RenditionChoice
) => {
  const levelResolutions = readLevelResolutions(hls)

  renditionsByVideo.set(video, {
    resolutions: [...new Set(levelResolutions)].toSorted((first, second) => {
      return second - first
    }),
    chosen,
    playingResolution: levelResolutions[hls.currentLevel] ?? null
  })
  video.dispatchEvent(new Event(RENDITIONS_CHANGE_EVENT))
}

const forgetRenditions = (video: HTMLVideoElement) => {
  renditionsByVideo.delete(video)
  video.dispatchEvent(new Event(RENDITIONS_CHANGE_EVENT))
}

const openOnChosenRendition = (hls: HlsPlayer): RenditionChoice => {
  const chosenResolution = readChosenResolution()

  if (chosenResolution === null) {
    return AUTO_RENDITION
  }

  const levelResolutions = readLevelResolutions(hls)
  const level = pickRenditionLevel(levelResolutions, chosenResolution)

  if (level === undefined) {
    return AUTO_RENDITION
  }

  hls.startLevel = level
  hls.loadLevel = level

  return levelResolutions[level] ?? AUTO_RENDITION
}

export const subscribeVideoRenditions = (
  video: HTMLVideoElement,
  onChange: () => void
) => {
  video.addEventListener(RENDITIONS_CHANGE_EVENT, onChange)

  return () => {
    video.removeEventListener(RENDITIONS_CHANGE_EVENT, onChange)
  }
}

export const readVideoRenditions = (video: HTMLVideoElement | null) => {
  return (video && renditionsByVideo.get(video)) ?? NO_RENDITIONS
}

export const chooseVideoRendition = (
  video: HTMLVideoElement,
  choice: RenditionChoice
) => {
  const hls = hlsPlayerByVideo.get(video)

  if (!hls) {
    return
  }

  hls.currentLevel =
    choice === AUTO_RENDITION
      ? HLS_AUTO_LEVEL
      : (pickRenditionLevel(readLevelResolutions(hls), choice) ??
        HLS_AUTO_LEVEL)
  rememberRenditionChoice(choice)
  publishRenditions(video, hls, choice)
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

  signal.addEventListener(
    'abort',
    () => {
      destroyHlsPlayer(video, hls)
    },
    { once: true }
  )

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
  const Hls = await loadHls()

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

export const attachHlsSource = createClientOnlyFn(
  (params: AttachHlsSourceParams) => {
    const abortController = new AbortController()

    void attachSource({ ...params, signal: abortController.signal })

    return () => {
      abortController.abort()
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
