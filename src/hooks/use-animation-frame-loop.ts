import React from 'react'
import { runAnimationFrames, type FrameDecision } from '~/lib/animation-frame'

type UseAnimationFrameLoopParams = {
  onFrame: () => FrameDecision
  isEnabled?: boolean
}

export const useAnimationFrameLoop = ({
  onFrame,
  isEnabled = true
}: UseAnimationFrameLoopParams) => {
  const handleFrame = React.useEffectEvent(onFrame)

  React.useEffect(() => {
    if (!isEnabled) {
      return () => {}
    }

    return runAnimationFrames(() => {
      return handleFrame()
    })
  }, [isEnabled])
}
