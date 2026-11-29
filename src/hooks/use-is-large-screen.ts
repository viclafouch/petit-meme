import { LARGE_SCREEN_QUERY } from '~/constants/media-query'
import { useMediaQuery } from '~/hooks/use-media-query'

export const useIsLargeScreen = () => {
  return useMediaQuery(LARGE_SCREEN_QUERY)
}
