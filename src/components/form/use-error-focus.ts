import React from 'react'
import { matchIsReducedMotion } from '~/lib/motion'

export const useErrorFocus = (error: Error | null) => {
  const errorRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (error !== null && errorRef.current) {
      errorRef.current.scrollIntoView({
        behavior: matchIsReducedMotion() ? 'auto' : 'smooth',
        block: 'nearest'
      })
      errorRef.current.focus({ preventScroll: true })
    }
  }, [error])

  return errorRef
}
