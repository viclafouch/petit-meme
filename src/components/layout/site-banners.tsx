import { CollapsibleBanner } from '~/components/layout/collapsible-banner'
import { LocaleBanner } from '~/components/layout/locale-banner'
import { OfferBanner } from '~/components/layout/offer-banner'
import { useBannerDismissal } from '~/components/layout/use-banner-dismissal'
import {
  LOCALE_BANNER_DISMISSAL,
  OFFER_BANNER_DISMISSAL
} from '~/constants/banner'
import type { Locale } from '~/paraglide/runtime'

type SiteBannersProps = {
  suggestedLocale: Locale | null
  isOfferShown: boolean
}

export const SiteBanners = ({
  suggestedLocale,
  isOfferShown
}: SiteBannersProps) => {
  const [isLocaleBannerDismissed, dismissLocaleBanner] = useBannerDismissal(
    LOCALE_BANNER_DISMISSAL
  )
  const [isOfferDismissed, dismissOffer] = useBannerDismissal(
    OFFER_BANNER_DISMISSAL
  )

  const isLocaleBannerShown =
    suggestedLocale !== null && !isLocaleBannerDismissed

  return (
    <>
      {suggestedLocale === null ? null : (
        <CollapsibleBanner isCollapsed={isLocaleBannerDismissed}>
          <LocaleBanner
            suggestedLocale={suggestedLocale}
            onDismiss={dismissLocaleBanner}
          />
        </CollapsibleBanner>
      )}
      {isOfferShown ? (
        <CollapsibleBanner
          isCollapsed={isOfferDismissed || isLocaleBannerShown}
        >
          <OfferBanner onDismiss={dismissOffer} />
        </CollapsibleBanner>
      ) : null}
    </>
  )
}
