import React from 'react'
import { useDebouncedCallback } from '@tanstack/react-pacer'
import { useEventListener } from '~/hooks/use-event-listener'

type UseSettledViewportHeightParams = {
  property: `--${string}`
  waitMs: number
}

export const useSettledViewportHeight = ({
  property,
  waitMs
}: UseSettledViewportHeightParams) => {
  const elementRef = React.useRef<HTMLElement | null>(null)

  const writeViewportHeight = () => {
    elementRef.current?.style.setProperty(property, `${window.innerHeight}px`)
  }

  const writeViewportHeightOnceSettled = useDebouncedCallback(
    writeViewportHeight,
    { wait: waitMs }
  )

  useEventListener({
    target: globalThis.window,
    types: 'resize',
    onEvent: () => {
      writeViewportHeightOnceSettled()
    }
  })

  return React.useCallback(
    (element: HTMLElement | null) => {
      elementRef.current = element
      element?.style.setProperty(property, `${window.innerHeight}px`)
    },
    [property]
  )
}
