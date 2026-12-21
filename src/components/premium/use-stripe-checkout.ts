import { toast } from 'sonner'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { type LinkOptions, useRouteContext } from '@tanstack/react-router'
import {
  ALREADY_SUBSCRIBED_ERROR_CODE,
  type BillingPeriod,
  PREMIUM_PLAN_NAME
} from '~/constants/plan'
import { getErrorMessage } from '~/helpers/error'
import { createLatch, type LatchEnd } from '~/helpers/promise'
import { useEventListener } from '~/hooks/use-event-listener'
import { rememberCheckoutIntent } from '~/lib/checkout-intent'
import { loadAuthClient } from '~/lib/load-auth-client'
import { yieldToMain } from '~/lib/main-thread'
import { trackPremiumCheckoutStarted } from '~/lib/premium-analytics'
import { captureWithFeature } from '~/lib/sentry'
import { toastPromise } from '~/lib/toast'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'
import { getPremiumSubscriptionQueryOpts } from '~/queries/subscription'
import { dialogIntent, useDialogStore } from '~/stores/dialog.store'

const openBillingPortal = async () => {
  const authClient = await loadAuthClient()
  const { error } = await authClient.subscription.billingPortal({
    locale: getLocale(),
    returnUrl: '/settings'
  })

  if (error) {
    throw new Error(getErrorMessage(error), { cause: error })
  }
}

const showAlreadySubscribed = (): LatchEnd => {
  toast.success(m.error_already_subscribed())

  return 'release'
}

const startCheckout = async (
  queryClient: QueryClient,
  billingPeriod: BillingPeriod
): Promise<LatchEnd> => {
  await yieldToMain()

  const premiumSubscription = await queryClient.query(
    getPremiumSubscriptionQueryOpts()
  )

  if (premiumSubscription) {
    return showAlreadySubscribed()
  }

  trackPremiumCheckoutStarted(billingPeriod)

  const authClient = await loadAuthClient()
  const { error } = await authClient.subscription.upgrade({
    plan: PREMIUM_PLAN_NAME,
    annual: billingPeriod === 'yearly',
    successUrl: '/checkout/success' satisfies LinkOptions['to'],
    cancelUrl: '/pricing' satisfies LinkOptions['to'],
    returnUrl: '/settings' satisfies LinkOptions['to']
  })

  if (error?.code === ALREADY_SUBSCRIBED_ERROR_CODE) {
    return showAlreadySubscribed()
  }

  if (error) {
    throw new Error(getErrorMessage(error), { cause: error })
  }

  return 'hold'
}

const checkoutLatch = createLatch(
  async (queryClient: QueryClient, billingPeriod: BillingPeriod) => {
    return toastPromise(startCheckout(queryClient, billingPeriod), {
      loading: m.common_loading()
    })
  }
)

export const useStripeCheckout = () => {
  const dialogStore = useDialogStore()
  const { user } = useRouteContext({ from: '__root__' })
  const queryClient = useQueryClient()

  useEventListener({
    target: globalThis.window,
    types: 'pageshow',
    onEvent: (event) => {
      if (event.persisted) {
        checkoutLatch.release()
      }
    }
  })

  const goToBillingPortal = async () => {
    if (!user) {
      dialogStore.actions.showDialog('auth')

      return
    }

    try {
      await toastPromise(openBillingPortal(), { loading: m.common_loading() })
    } catch (error) {
      captureWithFeature(error, 'stripe-checkout')
    }
  }

  const checkoutPremium = async (billingPeriod: BillingPeriod) => {
    if (!user) {
      rememberCheckoutIntent(billingPeriod)
      dialogStore.actions.showDialog('auth')

      return
    }

    try {
      await checkoutLatch.run(queryClient, billingPeriod)
    } catch (error) {
      captureWithFeature(error, 'stripe-checkout')
    }
  }

  return {
    goToBillingPortal,
    checkoutPremium,
    signInIntent: dialogIntent(user ? null : 'auth')
  }
}
