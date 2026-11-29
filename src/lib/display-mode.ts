import { STANDALONE_QUERY } from '~/constants/media-query'
import { subscribeToMediaQuery } from '~/lib/media-query'

export type DisplayMode = 'standalone' | 'browser'

export const matchIsStandalone = () => {
  return (
    window.matchMedia(STANDALONE_QUERY).matches ||
    ('standalone' in navigator && navigator.standalone === true)
  )
}

export const getDisplayMode = (): DisplayMode => {
  return matchIsStandalone() ? 'standalone' : 'browser'
}

export const subscribeToDisplayMode = (listener: () => void) => {
  return subscribeToMediaQuery(STANDALONE_QUERY, listener)
}
