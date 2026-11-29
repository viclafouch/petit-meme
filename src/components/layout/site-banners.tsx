import { AnnouncementBanner } from '~/components/layout/announcement-banner'
import { CollapsibleBanner } from '~/components/layout/collapsible-banner'
import { LocaleBanner } from '~/components/layout/locale-banner'
import { useBannerDismissal } from '~/components/layout/use-banner-dismissal'
import {
  ANNOUNCEMENT_BANNER_DISMISSAL,
  type BannerDismissal,
  LOCALE_BANNER_DISMISSAL
} from '~/constants/banner'
import type { Locale } from '~/paraglide/runtime'

type SiteAnnouncementProps = {
  dismissal: BannerDismissal
  isLocaleBannerShown: boolean
}

const SiteAnnouncement = ({
  dismissal,
  isLocaleBannerShown
}: SiteAnnouncementProps) => {
  const [isDismissed, dismiss] = useBannerDismissal(dismissal, false)

  return (
    <CollapsibleBanner isCollapsed={isDismissed || isLocaleBannerShown}>
      <AnnouncementBanner day={dismissal.dismissedValue} onDismiss={dismiss} />
    </CollapsibleBanner>
  )
}

type SiteBannersProps = {
  suggestedLocale: Locale | null
  isAnnouncementInitiallyDismissed: boolean
}

export const SiteBanners = ({
  suggestedLocale,
  isAnnouncementInitiallyDismissed
}: SiteBannersProps) => {
  const [isLocaleBannerDismissed, dismissLocaleBanner] = useBannerDismissal(
    LOCALE_BANNER_DISMISSAL,
    false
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
      {ANNOUNCEMENT_BANNER_DISMISSAL === null ||
      isAnnouncementInitiallyDismissed ? null : (
        <SiteAnnouncement
          dismissal={ANNOUNCEMENT_BANNER_DISMISSAL}
          isLocaleBannerShown={isLocaleBannerShown}
        />
      )}
    </>
  )
}
