import React from 'react'
import { subscribeToNothing } from '~/helpers/external-store'

export const useClientSnapshot = <TSnapshot>(
  getClientSnapshot: () => TSnapshot,
  serverSnapshot: TSnapshot
) => {
  return React.useSyncExternalStore(
    subscribeToNothing,
    getClientSnapshot,
    () => {
      return serverSnapshot
    }
  )
}
