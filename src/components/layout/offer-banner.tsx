import { Link } from '@tanstack/react-router'
import { AuroraBanner } from '~/components/layout/aurora-banner'
import { BannerCloseButton } from '~/components/layout/banner-close-button'
import { DiscountBadge, StruckPrice } from '~/components/premium/premium-price'
import { formatWelcomePrice } from '~/helpers/premium'
import { trackPremiumLinkClicked } from '~/lib/premium-analytics'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'

type OfferBannerProps = {
  onDismiss: () => void
}

export const OfferBanner = ({ onDismiss }: OfferBannerProps) => {
  return (
    <AuroraBanner hasAurora={false}>
      <div className="flex w-full items-center justify-center gap-2.5 pr-9 pl-2 sm:gap-3.5 sm:pl-9">
        <DiscountBadge className="px-2 py-0.5 text-xs" />
        <p className="text-xs text-balance sm:text-sm">
          {m.welcome_offer_banner({ price: formatWelcomePrice(getLocale()) })}{' '}
          <StruckPrice className="text-muted-foreground" />
        </p>
        <Link
          to="/pricing"
          className="relative shrink-0 text-xs font-semibold underline underline-offset-4 after:absolute after:-inset-3 focus-visible:focus-ring sm:text-sm lg:hidden"
          onClick={() => {
            trackPremiumLinkClicked('offer-banner')
          }}
        >
          {m.welcome_offer_cta()}
        </Link>
      </div>
      <BannerCloseButton onClick={onDismiss} />
    </AuroraBanner>
  )
}
