import React from 'react'
import { useVideoFrameLoop } from '~/hooks/use-video-frame-loop'

type ReelProgressProps = {
  video: HTMLVideoElement | null
}

export const ReelProgress = ({ video }: ReelProgressProps) => {
  const barRef = React.useRef<HTMLDivElement>(null)

  useVideoFrameLoop({
    video,
    onFrame: (mediaTime) => {
      const bar = barRef.current

      if (
        video &&
        bar &&
        Number.isFinite(video.duration) &&
        video.duration > 0
      ) {
        bar.style.scale = `${mediaTime / video.duration} 1`
      }
    }
  })

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-white/20"
    >
      <div
        ref={barRef}
        className="size-full origin-left bg-white [scale:0_1]"
      />
    </div>
  )
}
