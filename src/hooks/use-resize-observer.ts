import React from 'react'

export const useResizeObserver = <TElement extends Element>(
  onResize: (entry: ResizeObserverEntry, element: TElement) => void
) => {
  const onResizeRef = React.useRef(onResize)

  React.useLayoutEffect(() => {
    onResizeRef.current = onResize
  })

  return React.useCallback((element: TElement | null) => {
    if (element === null) {
      return () => {}
    }

    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) {
        onResizeRef.current(entry, element)
      }
    })

    observer.observe(element)

    return () => {
      observer.disconnect()
    }
  }, [])
}
