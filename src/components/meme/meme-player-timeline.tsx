import React from 'react'
import {
  MediaActionTypes,
  useMediaDispatch,
  useMediaSelector
} from 'media-chrome/react/media-store'
import { Slider } from '@base-ui/react/slider'
import { PERCENT_SCALE } from '~/constants/number'
import { formatClockDuration } from '~/helpers/duration'
import { useAnimationFrameLoop } from '~/hooks/use-animation-frame-loop'
import { useEventListener } from '~/hooks/use-event-listener'
import { useIsMediaPlaying } from '~/hooks/use-is-media-playing'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'

const SCRUBBER_STEP_SECONDS = 0.01

const PLAYBACK_PROGRESS_PROPERTY = '--meme-scrubber-progress'

const formatTime = (seconds: number) => {
  return formatClockDuration(Math.floor(seconds), getLocale())
}

const toFiniteSeconds = (seconds: number | undefined) => {
  return seconds !== undefined && Number.isFinite(seconds) ? seconds : 0
}

const useMediaTimes = () => {
  const currentTime = toFiniteSeconds(
    useMediaSelector((state) => {
      return state.mediaCurrentTime
    })
  )
  const duration = toFiniteSeconds(
    useMediaSelector((state) => {
      return state.mediaDuration
    })
  )

  return {
    currentTime,
    duration,
    hasDuration: duration > 0
  }
}

const getBufferedEnd = (buffered: [number, number][] | undefined) => {
  return (
    buffered?.reduce((end, [, rangeEnd]) => {
      return Math.max(end, rangeEnd)
    }, 0) ?? 0
  )
}

const readPlaybackProgress = (video: HTMLVideoElement) => {
  return Number.isFinite(video.duration) && video.duration > 0
    ? video.currentTime / video.duration
    : 0
}

const writePlaybackProgress = (
  video: HTMLVideoElement,
  elements: (HTMLElement | null)[]
) => {
  const progress = String(readPlaybackProgress(video))

  for (const element of elements) {
    element?.style.setProperty(PLAYBACK_PROGRESS_PROPERTY, progress)
  }
}

const useFollowPlaybackProgress = (video: HTMLVideoElement | null) => {
  const indicatorRef = React.useRef<HTMLSpanElement>(null)
  const thumbRef = React.useRef<HTMLDivElement>(null)
  const isPlaying = useIsMediaPlaying(video)

  const writeProgress = () => {
    if (video) {
      writePlaybackProgress(video, [indicatorRef.current, thumbRef.current])
    }
  }

  React.useEffect(() => {
    if (video) {
      writePlaybackProgress(video, [indicatorRef.current, thumbRef.current])
    }
  }, [video])

  useAnimationFrameLoop({
    onFrame: () => {
      writeProgress()

      return 'continue'
    },
    isEnabled: isPlaying
  })

  useEventListener({
    target: video,
    types: ['pause', 'seeking', 'durationchange', 'emptied'],
    onEvent: writeProgress
  })

  return { indicatorRef, thumbRef }
}

type ScrubberProps = {
  video: HTMLVideoElement | null
}

export const Scrubber = ({ video }: ScrubberProps) => {
  const dispatch = useMediaDispatch()
  const { currentTime, duration, hasDuration } = useMediaTimes()
  const { indicatorRef, thumbRef } = useFollowPlaybackProgress(video)
  const buffered = useMediaSelector((state) => {
    return state.mediaBuffered
  })
  const bufferedPercent = hasDuration
    ? (getBufferedEnd(buffered) / duration) * PERCENT_SCALE
    : 0

  const handleValueChange = (value: number | number[]) => {
    dispatch({
      type: MediaActionTypes.MEDIA_SEEK_REQUEST,
      detail: Array.isArray(value) ? value[0] : value
    })
  }

  return (
    <Slider.Root
      value={hasDuration ? Math.min(currentTime, duration) : 0}
      min={0}
      max={hasDuration ? duration : 1}
      step={SCRUBBER_STEP_SECONDS}
      disabled={!hasDuration}
      thumbAlignment="edge"
      onValueChange={handleValueChange}
    >
      <Slider.Control className="meme-scrubber-control">
        <Slider.Track className="meme-scrubber-track">
          <span
            aria-hidden="true"
            className="meme-scrubber-buffered"
            style={{ width: `${bufferedPercent}%` }}
          />
          <span aria-hidden="true" className="meme-scrubber-fill">
            <span ref={indicatorRef} className="meme-scrubber-indicator" />
          </span>
          <Slider.Thumb
            ref={thumbRef}
            className="meme-scrubber-thumb"
            aria-label={m.meme_video_position()}
            getAriaValueText={(_formattedValue, value) => {
              return m.meme_video_time({
                current: formatTime(value),
                total: formatTime(duration)
              })
            }}
          />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  )
}

export const TimeDisplay = () => {
  const { currentTime, duration, hasDuration } = useMediaTimes()

  if (!hasDuration) {
    return null
  }

  return (
    <span className="meme-player-time" aria-hidden="true">
      {formatTime(currentTime)}
      <span className="meme-player-time-total">
        {` / ${formatTime(duration)}`}
      </span>
    </span>
  )
}
