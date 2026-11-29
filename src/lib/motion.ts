import { REDUCED_MOTION_QUERY } from '~/constants/media-query'

export const matchIsReducedMotion = () => {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}
