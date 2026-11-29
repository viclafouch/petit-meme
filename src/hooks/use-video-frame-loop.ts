import React from 'react'
import { runAnimationFrames } from '~/lib/animation-frame'

const IS_VIDEO_FRAME_CALLBACK_SUPPORTED =
  typeof HTMLVideoElement !== 'undefined' &&
  'requestVideoFrameCallback' in HTMLVideoElement.prototype

type FollowFramesParams = {
  video: HTMLVideoElement
  onFrame: (mediaTime: number) => void
}

const followPresentedFrames = ({ video, onFrame }: FollowFramesParams) => {
  let frameRequestId = 0

  const followPresentedFrame: VideoFrameRequestCallback = (
    _now,
    { mediaTime }
  ) => {
    onFrame(mediaTime)
    frameRequestId = video.requestVideoFrameCallback(followPresentedFrame)
  }

  frameRequestId = video.requestVideoFrameCallback(followPresentedFrame)

  return () => {
    video.cancelVideoFrameCallback(frameRequestId)
  }
}

const followAnimationFrames = ({ video, onFrame }: FollowFramesParams) => {
  return runAnimationFrames(() => {
    onFrame(video.currentTime)

    return 'continue'
  })
}

type UseVideoFrameLoopParams = {
  video: HTMLVideoElement | null
  onFrame: (mediaTime: number) => void
  isEnabled?: boolean
}

export const useVideoFrameLoop = ({
  video,
  onFrame,
  isEnabled = true
}: UseVideoFrameLoopParams) => {
  const handleFrame = React.useEffectEvent(onFrame)

  React.useEffect(() => {
    if (!video || !isEnabled) {
      return () => {}
    }

    const followFrames = IS_VIDEO_FRAME_CALLBACK_SUPPORTED
      ? followPresentedFrames
      : followAnimationFrames

    return followFrames({
      video,
      onFrame: (mediaTime) => {
        handleFrame(mediaTime)
      }
    })
  }, [video, isEnabled])
}
