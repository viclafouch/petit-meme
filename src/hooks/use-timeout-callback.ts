import React from 'react'

export const useTimeoutCallback = () => {
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )

  React.useEffect(() => {
    return () => {
      clearTimeout(timerRef.current)
    }
  }, [])

  const cancel = () => {
    clearTimeout(timerRef.current)
  }

  const schedule = (run: () => void, delayMs: number) => {
    cancel()
    timerRef.current = setTimeout(run, delayMs)
  }

  return { schedule, cancel }
}
