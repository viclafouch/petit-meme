export const IS_VIDEO_FRAME_CALLBACK_SUPPORTED =
  typeof HTMLVideoElement !== 'undefined' &&
  'requestVideoFrameCallback' in HTMLVideoElement.prototype

export const afterPresentedFrame = (
  video: HTMLVideoElement,
  onPresented: () => void
) => {
  if (IS_VIDEO_FRAME_CALLBACK_SUPPORTED) {
    video.requestVideoFrameCallback(() => {
      onPresented()
    })

    return
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(onPresented)
  })
}
