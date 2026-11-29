import React from 'react'
import { matchIsDataSaverOn } from '~/lib/data-saver'

const subscribe = (onStoreChange: () => void) => {
  const connection = 'connection' in navigator ? navigator.connection : null

  if (!(connection instanceof EventTarget)) {
    return () => {}
  }

  connection.addEventListener('change', onStoreChange)

  return () => {
    connection.removeEventListener('change', onStoreChange)
  }
}

const getServerSnapshot = () => {
  return false
}

export const useSaveData = () => {
  return React.useSyncExternalStore(
    subscribe,
    matchIsDataSaverOn,
    getServerSnapshot
  )
}
