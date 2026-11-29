export type FrameDecision = 'continue' | 'stop'

export const runAnimationFrames = (onFrame: () => FrameDecision) => {
  let frameRequestId = 0

  const followFrame = () => {
    if (onFrame() === 'continue') {
      frameRequestId = requestAnimationFrame(followFrame)
    }
  }

  frameRequestId = requestAnimationFrame(followFrame)

  return () => {
    cancelAnimationFrame(frameRequestId)
  }
}
