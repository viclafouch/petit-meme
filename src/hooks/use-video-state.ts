import React from 'react'
import { useEventListener } from '~/hooks/use-event-listener'

export type VideoState = 'playing' | 'paused' | 'waiting'

const VIDEO_STATE_EVENTS = [
  'playing',
  'pause',
  'emptied',
  'waiting'
] as const satisfies readonly (keyof HTMLMediaElementEventMap)[]

const VIDEO_STATE_BY_EVENT = {
  playing: 'playing',
  pause: 'paused',
  emptied: 'paused',
  waiting: 'waiting'
} as const satisfies Record<(typeof VIDEO_STATE_EVENTS)[number], VideoState>

const matchIsVideoStateEvent = (
  type: string
): type is (typeof VIDEO_STATE_EVENTS)[number] => {
  return Object.hasOwn(VIDEO_STATE_BY_EVENT, type)
}

export const useVideoState = (video: HTMLVideoElement | null) => {
  const [videoState, setVideoState] = React.useState<VideoState>('paused')

  useEventListener({
    target: video,
    types: VIDEO_STATE_EVENTS,
    onEvent: (event) => {
      if (matchIsVideoStateEvent(event.type)) {
        setVideoState(VIDEO_STATE_BY_EVENT[event.type])
      }
    }
  })

  return videoState
}
