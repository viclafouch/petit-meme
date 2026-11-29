import React from 'react'
import { usePageVisibility } from '~/hooks/use-page-visibility'

const requestScreenWakeLock = async () => {
  try {
    return await navigator.wakeLock.request('screen')
  } catch {
    return null
  }
}

type UseScreenWakeLockParams = {
  enabled: boolean
}

export const useScreenWakeLock = ({ enabled }: UseScreenWakeLockParams) => {
  const isPageVisible = usePageVisibility()

  React.useEffect(() => {
    if (!enabled || !isPageVisible || !('wakeLock' in navigator)) {
      return () => {}
    }

    let sentinel: WakeLockSentinel | null = null
    let isReleased = false

    const acquire = async () => {
      sentinel = await requestScreenWakeLock()

      if (isReleased) {
        void sentinel?.release()
      }
    }

    void acquire()

    return () => {
      isReleased = true
      void sentinel?.release()
    }
  }, [enabled, isPageVisible])
}
