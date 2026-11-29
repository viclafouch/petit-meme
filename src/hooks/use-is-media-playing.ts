import React from 'react'

const PLAYBACK_EVENTS = ['play', 'pause', 'emptied'] as const

const getServerSnapshot = () => {
  return false
}

export const useIsMediaPlaying = (media: HTMLMediaElement | null) => {
  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      if (!media) {
        return () => {}
      }

      const listeners = new AbortController()

      for (const type of PLAYBACK_EVENTS) {
        media.addEventListener(type, onStoreChange, {
          signal: listeners.signal
        })
      }

      return () => {
        listeners.abort()
      }
    },
    [media]
  )

  const getSnapshot = () => {
    return media !== null && !media.paused
  }

  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
