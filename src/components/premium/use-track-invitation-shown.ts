import React from 'react'
import {
  type PremiumSurface,
  trackPremiumInvitationShown
} from '~/lib/premium-analytics'

export const useTrackInvitationShown = (
  isOpen: boolean,
  surface: PremiumSurface
) => {
  React.useEffect(() => {
    if (isOpen) {
      trackPremiumInvitationShown(surface)
    }
  }, [isOpen, surface])
}
