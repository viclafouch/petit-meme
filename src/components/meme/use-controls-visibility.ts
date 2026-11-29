import React from 'react'
import { useEventListener } from '~/hooks/use-event-listener'
import { useTimeoutCallback } from '~/hooks/use-timeout-callback'
import { useTouchTap } from '~/hooks/use-touch-tap'

const CONTROLS_IDLE_DELAY_MS = 2500

const matchIsHoverPointer = (pointerType: string) => {
  return pointerType !== 'touch'
}

const matchIsFocusingControls = (controls: HTMLElement) => {
  return controls.matches(':has(:focus-visible)')
}

const matchIsHoldingControls = (
  controls: HTMLElement,
  isHoverPointer: boolean
) => {
  if (
    matchIsFocusingControls(controls) ||
    controls.matches(':has([data-dragging])')
  ) {
    return true
  }

  return (
    isHoverPointer &&
    controls.matches(':has(button:hover, .meme-scrubber-control:hover)')
  )
}

type UseControlsVisibilityParams = {
  video: HTMLVideoElement | null
  player: HTMLElement | null
  isPaused: boolean
}

export const useControlsVisibility = ({
  video,
  player,
  isPaused
}: UseControlsVisibilityParams) => {
  const controlsRef = React.useRef<HTMLDivElement>(null)
  const isHoverPointerRef = React.useRef(false)
  const [isShown, setIsShown] = React.useState(false)
  const idleTimer = useTimeoutCallback()
  const isTrackingIdle = isShown && !isPaused && player !== null

  useTouchTap({
    surface: player,
    target: video,
    onTap: () => {
      setIsShown((wasShown) => {
        return !wasShown
      })
    }
  })

  useEventListener({
    target: player,
    types: 'pointerdown',
    onEvent: (event) => {
      isHoverPointerRef.current = matchIsHoverPointer(event.pointerType)
    }
  })

  useEventListener({
    target: player,
    types: 'pointermove',
    onEvent: (event) => {
      isHoverPointerRef.current = matchIsHoverPointer(event.pointerType)

      if (isHoverPointerRef.current) {
        setIsShown(true)
      }
    }
  })

  useEventListener({
    target: player,
    types: 'pointerleave',
    onEvent: (event) => {
      const controls = controlsRef.current

      if (
        matchIsHoverPointer(event.pointerType) &&
        !(controls && matchIsFocusingControls(controls))
      ) {
        setIsShown(false)
      }
    }
  })

  useEventListener({
    target: player,
    types: 'focusin',
    onEvent: (event) => {
      if (
        event.target instanceof Element &&
        event.target.matches(':focus-visible')
      ) {
        setIsShown(true)
      }
    }
  })

  useEventListener({
    target: player,
    types: 'keyup',
    onEvent: () => {
      setIsShown(true)
    }
  })

  const scheduleIdleHide = () => {
    idleTimer.schedule(() => {
      const controls = controlsRef.current

      if (
        controls &&
        matchIsHoldingControls(controls, isHoverPointerRef.current)
      ) {
        scheduleIdleHide()

        return
      }

      setIsShown(false)
    }, CONTROLS_IDLE_DELAY_MS)
  }

  const startIdleHide = React.useEffectEvent(scheduleIdleHide)
  const stopIdleHide = React.useEffectEvent(idleTimer.cancel)

  React.useEffect(() => {
    if (!isTrackingIdle) {
      return () => {}
    }

    startIdleHide()

    return () => {
      stopIdleHide()
    }
  }, [isTrackingIdle])

  useEventListener({
    target: player,
    types: ['pointermove', 'pointerdown', 'keyup'],
    isEnabled: isTrackingIdle,
    onEvent: scheduleIdleHide
  })

  return { controlsRef, isShown }
}
