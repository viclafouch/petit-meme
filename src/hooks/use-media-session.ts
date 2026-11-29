import React from 'react'

type UseMediaSessionParams = {
  media: HTMLMediaElement | null
  isActive: boolean
  title: string
  artist: string
  artworkUrl: string
  onNextTrack?: () => void
  onPreviousTrack?: () => void
}

const MEDIA_SESSION_ACTIONS = [
  'play',
  'pause',
  'nexttrack',
  'previoustrack'
] as const satisfies readonly MediaSessionAction[]

const setActionHandler = (
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null
) => {
  try {
    navigator.mediaSession.setActionHandler(action, handler)

    return true
  } catch {
    return false
  }
}

export const useMediaSession = ({
  media,
  isActive,
  title,
  artist,
  artworkUrl,
  onNextTrack,
  onPreviousTrack
}: UseMediaSessionParams) => {
  const goToNextTrack = React.useEffectEvent(() => {
    onNextTrack?.()
  })
  const goToPreviousTrack = React.useEffectEvent(() => {
    onPreviousTrack?.()
  })
  const hasTrackNavigation = Boolean(onNextTrack ?? onPreviousTrack)

  React.useEffect(() => {
    if (!media || !isActive || !('mediaSession' in navigator)) {
      return () => {}
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      artwork: [{ src: artworkUrl, type: 'image/jpeg' }]
    })
    setActionHandler('play', () => {
      void media.play()
    })
    setActionHandler('pause', () => {
      media.pause()
    })

    if (hasTrackNavigation) {
      setActionHandler('nexttrack', goToNextTrack)
      setActionHandler('previoustrack', goToPreviousTrack)
    }

    return () => {
      navigator.mediaSession.metadata = null

      for (const action of MEDIA_SESSION_ACTIONS) {
        setActionHandler(action, null)
      }
    }
  }, [media, isActive, title, artist, artworkUrl, hasTrackNavigation])
}
