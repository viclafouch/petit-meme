import React from 'react'

type UseTimeoutParams<TResetKey> = {
  callback: (resetKey: TResetKey | undefined) => void
  delayMs: number
  isEnabled?: boolean
  resetKey?: TResetKey
}

export const useTimeout = <TResetKey = undefined>({
  callback,
  delayMs,
  isEnabled = true,
  resetKey
}: UseTimeoutParams<TResetKey>) => {
  const onTimeout = React.useEffectEvent(callback)

  React.useEffect(() => {
    if (!isEnabled) {
      return () => {}
    }

    const timer = setTimeout(() => {
      onTimeout(resetKey)
    }, delayMs)

    return () => {
      clearTimeout(timer)
    }
  }, [delayMs, isEnabled, resetKey])
}
