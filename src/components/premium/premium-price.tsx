import {
  type BillingPeriod,
  getBillingPeriodLabel,
  PREMIUM_PLAN_PRICING,
  WELCOME_OFFER
} from '~/constants/plan'
import { MONTHS_IN_YEAR } from '~/constants/time'
import { formatDiscount } from '~/helpers/number'
import {
  formatFullMonthlyPrice,
  formatPremiumPrice,
  formatWelcomePrice
} from '~/helpers/premium'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'

type StruckPriceProps = {
  className?: string
}

export const StruckPrice = ({ className }: StruckPriceProps) => {
  const fullPrice = formatFullMonthlyPrice(getLocale())

  return (
    <>
      <span className="sr-only">
        {m.welcome_offer_instead_of({ price: fullPrice })}
      </span>
      <s aria-hidden="true" className={className}>
        {fullPrice}
      </s>
    </>
  )
}

type DiscountBadgeProps = {
  className?: string
}

export const DiscountBadge = ({ className }: DiscountBadgeProps) => {
  return (
    <span
      className={cn(
        'shrink-0 rounded-full bg-sale-strong leading-none font-bold text-white',
        className
      )}
    >
      {formatDiscount(WELCOME_OFFER.discountShare, getLocale())}
    </span>
  )
}

type PremiumPriceProps = {
  hasWelcomeOffer: boolean
  billingPeriod?: BillingPeriod
  className?: string
}

export const PremiumPrice = ({
  hasWelcomeOffer,
  billingPeriod = 'monthly',
  className
}: PremiumPriceProps) => {
  const { priceInCents } = PREMIUM_PLAN_PRICING[billingPeriod]

  if (hasWelcomeOffer && billingPeriod === 'monthly') {
    return (
      <div className={cn('flex flex-col gap-2', className)}>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <strong className="order-2 font-bricolage leading-none font-bold text-sale">
            {formatWelcomePrice(getLocale())}
          </strong>
          <StruckPrice className="order-1 text-struck font-semibold text-muted-foreground" />
          <DiscountBadge className="order-3 px-2.5 py-1 text-sm" />
        </p>
        <p className="max-w-xs text-sm text-pretty text-muted-foreground">
          {m.welcome_offer_then({ price: formatFullMonthlyPrice(getLocale()) })}
        </p>
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <strong className="font-bricolage leading-none font-bold">
          {formatPremiumPrice(priceInCents, getLocale())}
        </strong>
        <span className="text-base font-medium text-muted-foreground">
          {getBillingPeriodLabel(billingPeriod)}
        </span>
      </p>
      <p className="max-w-xs text-sm text-pretty text-muted-foreground">
        {billingPeriod === 'yearly'
          ? `${m.pricing_yearly_breakdown({
              price: formatPremiumPrice(
                Math.round(priceInCents / MONTHS_IN_YEAR),
                getLocale()
              )
            })}. `
          : null}
        {m.premium_price_cancel()}
      </p>
    </div>
  )
}
