import React from 'react'
import { subscribeToNothing } from '~/helpers/external-store'
import { lazyComponent } from '~/lib/lazy-component'
import {
  readVideoRenditions,
  subscribeVideoRenditions
} from '~/lib/video-rendition'

const MIN_RENDITIONS_TO_CHOOSE = 2

const LazyMemeQualityPicker = lazyComponent(async () => {
  const { MemeQualityPicker } = await import('./meme-quality-picker')

  return MemeQualityPicker
})

const getServerRenditions = () => {
  return readVideoRenditions(null)
}

const useVideoRenditions = (video: HTMLVideoElement | null) => {
  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      return video
        ? subscribeVideoRenditions(video, onStoreChange)
        : subscribeToNothing()
    },
    [video]
  )

  const getSnapshot = () => {
    return readVideoRenditions(video)
  }

  return React.useSyncExternalStore(subscribe, getSnapshot, getServerRenditions)
}

type MemeQualityMenuProps = {
  video: HTMLVideoElement | null
}

export const MemeQualityMenu = ({ video }: MemeQualityMenuProps) => {
  const renditions = useVideoRenditions(video)

  if (!video || renditions.resolutions.length < MIN_RENDITIONS_TO_CHOOSE) {
    return null
  }

  return (
    <React.Suspense fallback={null}>
      <LazyMemeQualityPicker video={video} {...renditions} />
    </React.Suspense>
  )
}
