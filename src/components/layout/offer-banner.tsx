import { Link } from '@tanstack/react-router'
import { AuroraBanner } from '~/components/layout/aurora-banner'
import { BannerCloseButton } from '~/components/layout/banner-close-button'
import { DiscountBadge } from '~/components/premium/premium-price'
import { formatFullMonthlyPrice, formatWelcomePrice } from '~/helpers/premium'
import { trackPremiumLinkClicked } from '~/lib/premium-analytics'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'

type OfferBannerProps = {
  onDismiss: () => void
}

export const OfferBanner = ({ onDismiss }: OfferBannerProps) => {
  const price = formatWelcomePrice(getLocale())

  return (
    <AuroraBanner hasAurora={false}>
      <div className="flex w-full items-center justify-center gap-2.5 pr-9 pl-1 sm:pl-9">
        <DiscountBadge className="px-2 py-1 text-xs max-xs:hidden" />
        <p className="text-label text-balance sm:text-sm">
          <span className="lg:hidden">
            {m.welcome_offer_banner_short({ price })}
          </span>
          <span className="max-lg:hidden">
            {m.welcome_offer_banner({
              price,
              fullPrice: formatFullMonthlyPrice(getLocale())
            })}
          </span>
        </p>
        <Link
          to="/pricing"
          className="-my-1.5 flex min-h-11 shrink-0 items-center rounded-full focus-visible:focus-ring lg:hidden"
          onClick={() => {
            trackPremiumLinkClicked('offer-banner')
          }}
        >
          <span className="pill pill-premium min-h-7 px-3 text-xs shadow-premium-edge">
            {m.nav_upgrade_premium()}
          </span>
        </Link>
      </div>
      <BannerCloseButton onClick={onDismiss} />
    </AuroraBanner>
  )
}
