import React from 'react'

export const useAnimationsFinished = (element: Element | null) => {
  const [isFinished, setIsFinished] = React.useState(false)

  React.useEffect(() => {
    if (element === null) {
      return () => {}
    }

    const lifecycle = new AbortController()

    const waitForAnimations = async () => {
      await Promise.allSettled(
        element.getAnimations().map((animation) => {
          return animation.finished
        })
      )

      if (!lifecycle.signal.aborted) {
        setIsFinished(true)
      }
    }

    void waitForAnimations()

    return () => {
      lifecycle.abort()
    }
  }, [element])

  return isFinished
}
