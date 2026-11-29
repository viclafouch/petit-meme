import React from 'react'
import { captureException } from '~/lib/sentry'

export const useCaptureException = (error: unknown) => {
  React.useEffect(() => {
    captureException(error)
  }, [error])
}
