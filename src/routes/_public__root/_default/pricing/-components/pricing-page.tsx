import React from 'react'
import { Crown, ShieldCheck } from 'lucide-react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { PremiumPrice } from '~/components/premium/premium-price'
import { useStripeCheckout } from '~/components/premium/use-stripe-checkout'
import { useWelcomeOffer } from '~/components/premium/use-welcome-offer'
import type { BillingPeriod } from '~/constants/plan'
import { matchIsPremiumGranted } from '~/helpers/role'
import { takeCheckoutIntent } from '~/lib/checkout-intent'
import { m } from '~/paraglide/messages'
import { getPremiumSubscriptionQueryOpts } from '~/queries/subscription'
import { BillingToggle } from './billing-toggle'
import { PlanComparison } from './plan-comparison'
import { PremiumReasons } from './premium-reasons'
import { PricingFaq } from './pricing-faq'

const BILLING_PERIODS = [
  'monthly',
  'yearly'
] as const satisfies readonly BillingPeriod[]

const PremiumOffer = () => {
  const { user } = useRouteContext({ from: '__root__' })
  const { checkoutPremium, signInIntent } = useStripeCheckout()
  const hasWelcomeOffer = useWelcomeOffer()
  const [billingPeriod, setBillingPeriod] =
    React.useState<BillingPeriod>('monthly')
  const userId = user?.id

  const resumeCheckout = React.useEffectEvent(() => {
    const pendingBillingPeriod = takeCheckoutIntent()

    if (pendingBillingPeriod !== null) {
      void checkoutPremium(pendingBillingPeriod)
    }
  })

  React.useEffect(() => {
    if (userId !== undefined) {
      resumeCheckout()
    }
  }, [userId])

  return (
    <div className="flex w-full flex-col items-start gap-6">
      <BillingToggle
        billingPeriod={billingPeriod}
        onBillingPeriodChange={setBillingPeriod}
      />
      <div aria-live="polite" className="grid">
        {BILLING_PERIODS.map((period) => {
          const isShown = period === billingPeriod

          return (
            <div
              key={period}
              inert={!isShown}
              data-hidden={isShown ? undefined : ''}
              className="[grid-area:1/1] transition-[opacity,filter,visibility] duration-(--duration-base) ease-(--ease-out-strong) data-hidden:invisible data-hidden:opacity-0 data-hidden:blur-swap"
            >
              <PremiumPrice
                hasWelcomeOffer={hasWelcomeOffer}
                billingPeriod={period}
                className="text-5xl sm:text-6xl"
              />
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className="pill pill-premium min-h-14 w-full px-8 text-lg sm:w-auto"
        onClick={() => {
          void checkoutPremium(billingPeriod)
        }}
        {...signInIntent}
      >
        <Crown aria-hidden="true" className="size-5" />
        {m.nav_upgrade_premium()}
      </button>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
        {m.pricing_guarantee_secure_payment()}
      </p>
    </div>
  )
}

const ActiveSubscription = () => {
  const { goToBillingPortal } = useStripeCheckout()

  return (
    <div className="flex w-full flex-col items-start gap-5">
      <PlanStatus label={m.pricing_active_plan_sr()} />
      <button
        type="button"
        className="pill min-h-12 px-6 text-base"
        onClick={() => {
          void goToBillingPortal()
        }}
      >
        {m.pricing_manage()}
      </button>
    </div>
  )
}

type PlanStatusProps = {
  label: string
}

const PlanStatus = ({ label }: PlanStatusProps) => {
  return (
    <p className="amber-badge flex items-center gap-2 px-4 py-2 text-base">
      <Crown aria-hidden="true" className="size-4.5 fill-current" />
      {label}
    </p>
  )
}

const PlanAction = () => {
  const { user } = useRouteContext({ from: '__root__' })
  const premiumSubscriptionQuery = useSuspenseQuery(
    getPremiumSubscriptionQueryOpts()
  )

  if (user && premiumSubscriptionQuery.data !== null) {
    return <ActiveSubscription />
  }

  if (user && matchIsPremiumGranted(user)) {
    return <PlanStatus label={m.premium_granted_for_life()} />
  }

  return <PremiumOffer />
}

export const PricingPage = () => {
  return (
    <div className="flex flex-col gap-28 pb-16 lg:gap-36">
      <div className="grid items-center gap-x-16 gap-y-14 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:py-10">
        <div className="flex flex-col items-start gap-7 lg:max-xl:grid lg:max-xl:grid-cols-2 lg:max-xl:items-center lg:max-xl:gap-x-16">
          <div className="flex flex-col gap-4">
            <h1 className="max-w-[12ch] font-bricolage text-5xl leading-none font-bold tracking-tight text-balance sm:text-6xl">
              {m.pricing_heading()}
            </h1>
            <p className="max-w-[36ch] text-lg text-pretty text-muted-foreground">
              {m.pricing_description()}
            </p>
          </div>
          <PlanAction />
        </div>
        <PlanComparison />
      </div>
      <PremiumReasons />
      <PricingFaq />
    </div>
  )
}
