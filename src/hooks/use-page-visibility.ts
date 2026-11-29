import React from 'react'

const subscribe = (onStoreChange: () => void) => {
  document.addEventListener('visibilitychange', onStoreChange)

  return () => {
    document.removeEventListener('visibilitychange', onStoreChange)
  }
}

const getSnapshot = () => {
  return document.visibilityState === 'visible'
}

const getServerSnapshot = () => {
  return true
}

export const usePageVisibility = () => {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
