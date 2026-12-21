import { expect, type Page } from '@playwright/test'
import { PREMIUM_PLAN_NAME, WELCOME_OFFER } from '~/constants/plan'
import { m } from '~/paraglide/messages'
import {
  completeCheckout,
  expectActiveSubscription,
  expectCheckoutSession,
  findSubscription,
  startCheckout
} from './checkout-flow'
import { E2E_PASSWORD, E2E_ROLES } from './constants'
import { E2E_NAMED_MEMES } from './content'
import {
  E2E_STRIPE_ORIGIN,
  E2E_STRIPE_PRICE_IDS,
  resolveStorageStatePath
} from './env'
import { test } from './fixtures'
import { expectVisibleAfterReload, repeatUntilVisible } from './hydration'
import { formatPremiumMonthlyPrice } from './offer'

const CHECKOUT_TIMEOUT_MS = 90_000

const CAP_LIFT_MEME_PATHNAME = `/memes/${E2E_NAMED_MEMES.mostViewed.id}`

const bookmarkTheMemeOverTheFreeCap = async (page: Page) => {
  await page.goto(CAP_LIFT_MEME_PATHNAME)

  const removeBookmarkButton = page.getByRole('button', {
    name: m.meme_bookmarked(),
    pressed: true
  })

  await repeatUntilVisible(() => {
    return page
      .getByRole('button', { name: m.meme_bookmark(), pressed: false })
      .click()
  }, removeBookmarkButton)

  await expectVisibleAfterReload(page, removeBookmarkButton)
}

test.describe('a monthly checkout', () => {
  test.use({ storageState: resolveStorageStatePath('checkout') })

  test.describe.configure({ timeout: CHECKOUT_TIMEOUT_MS })

  test('turns the User into a Premium, first month at the welcome price, and lifts the free cap', async ({
    page
  }) => {
    await page.goto('/pricing')
    const checkoutSession = await startCheckout(page)
    await expectCheckoutSession(checkoutSession, {
      referenceId: E2E_ROLES.checkout.id,
      priceId: E2E_STRIPE_PRICE_IDS.monthly,
      couponId: WELCOME_OFFER.couponId
    })
    expect(checkoutSession.amount_total).toBe(
      WELCOME_OFFER.firstMonthPriceInCents
    )
    await completeCheckout(page, checkoutSession)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectActiveSubscription(E2E_ROLES.checkout.id)

    expect(await findSubscription(E2E_ROLES.checkout.id)).toMatchObject({
      plan: PREMIUM_PLAN_NAME,
      status: 'active',
      billingInterval: 'month',
      stripeCustomerId: expect.stringMatching(/^cus_/u),
      stripeSubscriptionId: expect.stringMatching(/^sub_/u),
      periodStart: expect.any(Date),
      periodEnd: expect.any(Date)
    })

    await page.goto('/pricing')
    await expect(page.getByText(m.pricing_active_plan_sr())).toBeVisible()

    await bookmarkTheMemeOverTheFreeCap(page)
  })
})

test.describe('an annual checkout', () => {
  test.use({ storageState: resolveStorageStatePath('checkoutAnnual') })

  test('turns the User into a Premium billed by the year', async ({ page }) => {
    await page.goto('/pricing')

    await repeatUntilVisible(
      async () => {
        await page.getByRole('radio', { name: m.pricing_yearly() }).click()
      },
      page.getByRole('radio', { name: m.pricing_yearly(), checked: true })
    )

    const checkoutSession = await startCheckout(page)
    await expectCheckoutSession(checkoutSession, {
      referenceId: E2E_ROLES.checkoutAnnual.id,
      priceId: E2E_STRIPE_PRICE_IDS.yearly,
      couponId: null
    })
    await completeCheckout(page, checkoutSession)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectActiveSubscription(E2E_ROLES.checkoutAnnual.id)

    expect(await findSubscription(E2E_ROLES.checkoutAnnual.id)).toMatchObject({
      plan: PREMIUM_PLAN_NAME,
      status: 'active',
      billingInterval: 'year',
      stripeCustomerId: expect.stringMatching(/^cus_/u),
      stripeSubscriptionId: expect.stringMatching(/^sub_/u),
      periodStart: expect.any(Date),
      periodEnd: expect.any(Date)
    })
  })
})

test.describe('a former subscriber', () => {
  test.use({ storageState: resolveStorageStatePath('checkoutReturning') })

  test('reads the full price and pays it from the first month', async ({
    page
  }) => {
    await page.goto('/pricing')

    await expect(
      page.getByText(
        m.welcome_offer_then({ price: formatPremiumMonthlyPrice() })
      )
    ).toBeHidden()

    const checkoutSession = await startCheckout(page)

    await expectCheckoutSession(checkoutSession, {
      referenceId: E2E_ROLES.checkoutReturning.id,
      priceId: E2E_STRIPE_PRICE_IDS.monthly,
      couponId: null
    })
  })
})

test.describe('a Visitor who chooses Premium', () => {
  test('goes straight to the payment once signed in', async ({ page }) => {
    await page.goto('/pricing')

    const dialog = page.getByRole('dialog')

    await repeatUntilVisible(() => {
      return page
        .getByRole('main')
        .getByRole('button', { name: m.nav_upgrade_premium() })
        .click()
    }, dialog)

    const loginPanel = dialog.getByRole('tabpanel')

    await loginPanel
      .getByRole('textbox', { name: m.common_email() })
      .fill(E2E_ROLES.checkoutAfterSignIn.email)
    await loginPanel.getByLabel(m.common_password()).fill(E2E_PASSWORD)
    await loginPanel.getByRole('button', { name: m.nav_sign_in() }).click()

    await expect(page).toHaveURL(
      new RegExp(`^${E2E_STRIPE_ORIGIN}/c/pay/`, 'u'),
      { timeout: CHECKOUT_TIMEOUT_MS }
    )
  })
})
