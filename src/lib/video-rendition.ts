import { AUTO_RENDITION, type RenditionChoice } from '~/constants/video'
import {
  pickRenditionLevel,
  resolveRenditionResolution
} from '~/helpers/video-rendition'
import { type HlsPlayer, hlsPlayerByVideo } from '~/lib/hls'

const HLS_AUTO_LEVEL = -1

const CHOSEN_RESOLUTION_STORAGE_KEY = 'meme-video-resolution'

const RENDITIONS_CHANGE_EVENT = 'renditionschange'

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

export const publishRenditions = (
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

export const forgetRenditions = (video: HTMLVideoElement) => {
  renditionsByVideo.delete(video)
  video.dispatchEvent(new Event(RENDITIONS_CHANGE_EVENT))
}

export const openOnChosenRendition = (hls: HlsPlayer): RenditionChoice => {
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
