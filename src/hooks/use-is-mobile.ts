import { MOBILE_QUERY } from '~/constants/media-query'
import { useMediaQuery } from '~/hooks/use-media-query'

export const useIsMobile = () => {
  return useMediaQuery(MOBILE_QUERY)
}
