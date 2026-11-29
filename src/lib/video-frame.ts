export const IS_VIDEO_FRAME_CALLBACK_SUPPORTED =
  typeof HTMLVideoElement !== 'undefined' &&
  'requestVideoFrameCallback' in HTMLVideoElement.prototype

const afterNextPaint = (onPainted: () => void) => {
  requestAnimationFrame(() => {
    requestAnimationFrame(onPainted)
  })
}

export const afterPresentedFrame = (
  video: HTMLVideoElement,
  onPresented: () => void
) => {
  if (!IS_VIDEO_FRAME_CALLBACK_SUPPORTED) {
    afterNextPaint(onPresented)

    return
  }

  const pauseWatch = new AbortController()

  const frameCallbackId = video.requestVideoFrameCallback(() => {
    pauseWatch.abort()
    onPresented()
  })

  video.addEventListener(
    'pause',
    () => {
      video.cancelVideoFrameCallback(frameCallbackId)
      afterNextPaint(onPresented)
    },
    { once: true, signal: pauseWatch.signal }
  )
}
