import React from 'react'
import { useEventListener } from '~/hooks/use-event-listener'

type UseTouchTapParams = {
  surface: HTMLElement | null
  target: Element | null
  onTap: () => void
}

export const useTouchTap = ({ surface, target, onTap }: UseTouchTapParams) => {
  const isTouchTapRef = React.useRef(false)
  const isEnabled = target !== null

  useEventListener({
    target: surface,
    types: 'pointerdown',
    isEnabled,
    onEvent: (event) => {
      isTouchTapRef.current =
        event.pointerType === 'touch' && event.target === target
    }
  })

  useEventListener({
    target: surface,
    types: 'pointercancel',
    isEnabled,
    onEvent: () => {
      isTouchTapRef.current = false
    }
  })

  useEventListener({
    target: surface,
    types: 'click',
    isEnabled,
    capture: true,
    onEvent: (event) => {
      if (!isTouchTapRef.current) {
        return
      }

      isTouchTapRef.current = false
      event.stopPropagation()
      event.preventDefault()
      onTap()
    }
  })
}
