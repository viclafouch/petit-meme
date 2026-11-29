import React from 'react'

type EventMapOf<TTarget> = TTarget extends Window
  ? WindowEventMap
  : TTarget extends Document
    ? DocumentEventMap
    : TTarget extends HTMLMediaElement
      ? HTMLMediaElementEventMap
      : TTarget extends HTMLElement
        ? HTMLElementEventMap
        : TTarget extends VisualViewport
          ? VisualViewportEventMap
          : Record<string, Event>

type EventTypeOf<TTarget> = keyof EventMapOf<TTarget> & string

type UseEventListenerParams<TTarget, TType extends EventTypeOf<TTarget>> = {
  target: TTarget | null | undefined
  types: TType | readonly TType[]
  onEvent: (event: EventMapOf<TTarget>[TType]) => void
  isEnabled?: boolean
  passive?: boolean
  capture?: boolean
}

export const useEventListener = <
  TTarget extends EventTarget,
  TType extends EventTypeOf<TTarget>
>({
  target,
  types,
  onEvent,
  isEnabled = true,
  passive,
  capture
}: UseEventListenerParams<TTarget, TType>) => {
  const handleEvent = React.useEffectEvent(onEvent)
  const typeList = typeof types === 'string' ? types : types.join(' ')

  React.useEffect(() => {
    if (!isEnabled || !target) {
      return () => {}
    }

    const listeners = new AbortController()

    for (const type of typeList.split(' ')) {
      target.addEventListener(
        type,
        (event) => {
          // oxlint-disable-next-line no-unsafe-type-assertion -- the DOM dispatches the event type registered under this name
          handleEvent(event as EventMapOf<TTarget>[TType])
        },
        { passive, capture, signal: listeners.signal }
      )
    }

    return () => {
      listeners.abort()
    }
  }, [target, typeList, isEnabled, passive, capture])
}
