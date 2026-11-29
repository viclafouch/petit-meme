import React from 'react'
import { subscribeToMediaQuery } from '~/lib/media-query'

const getServerSnapshot = () => {
  return false
}

export const useMediaQuery = (query: string) => {
  const subscribe = (onStoreChange: () => void) => {
    return subscribeToMediaQuery(query, onStoreChange)
  }

  const getSnapshot = () => {
    return window.matchMedia(query).matches
  }

  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
