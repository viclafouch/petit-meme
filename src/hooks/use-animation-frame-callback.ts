import React from 'react'
import { runAnimationFrames } from '~/lib/animation-frame'

export const useAnimationFrameCallback = (onFrame: () => void) => {
  const onFrameRef = React.useRef(onFrame)
  const cancelFrameRef = React.useRef<(() => void) | null>(null)

  React.useLayoutEffect(() => {
    onFrameRef.current = onFrame
  })

  React.useEffect(() => {
    return () => {
      cancelFrameRef.current?.()
    }
  }, [])

  return () => {
    if (cancelFrameRef.current !== null) {
      return
    }

    cancelFrameRef.current = runAnimationFrames(() => {
      cancelFrameRef.current = null
      onFrameRef.current()

      return 'stop'
    })
  }
}
