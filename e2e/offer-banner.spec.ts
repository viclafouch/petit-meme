import { expect, type Locator, type Page } from '@playwright/test'
import {
  COOKIE_LOCALE_BANNER_DISMISSED_KEY,
  COOKIE_OFFER_BANNER_DISMISSED_KEY
} from '~/constants/cookie'
import { getLocaleDisplayName } from '~/helpers/locale'
import { formatFullMonthlyPrice, formatWelcomePrice } from '~/helpers/premium'
import { m } from '~/paraglide/messages'
import { baseLocale, type Locale } from '~/paraglide/runtime'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilHidden } from './hydration'
import { E2E_ENGLISH_LOCALE } from './locales'
import { localizePathname } from './urls'
import { PHONE_VIEWPORT } from './viewports'

const getOffer = (page: Page, locale: Locale) => {
  return page.getByRole('status').filter({
    hasText: m.welcome_offer_banner(
      {
        price: formatWelcomePrice(locale),
        fullPrice: formatFullMonthlyPrice(locale)
      },
      { locale }
    )
  })
}

type CloseBannerParams = {
  banner: Locator
  locale: Locale
}

const closeBanner = ({ banner, locale }: CloseBannerParams) => {
  return repeatUntilHidden(() => {
    return banner
      .getByRole('button', { name: m.common_close({}, { locale }) })
      .click()
  }, banner)
}

test.describe('the welcome offer banner', () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies({ name: COOKIE_OFFER_BANNER_DISMISSED_KEY })
  })

  test('leaves the way to Premium to the navbar on a computer', async ({
    page
  }) => {
    await page.goto('/memes')

    const offer = getOffer(page, baseLocale)

    await expect(offer).toBeVisible()
    await expect(
      offer.getByRole('link', { name: m.nav_upgrade_premium() })
    ).toBeHidden()
  })

  test.describe('on a phone', () => {
    test.use({ viewport: PHONE_VIEWPORT, hasTouch: true })

    test('leads a Visitor to the pricing page, and stays in place there', async ({
      page
    }) => {
      await page.goto('/memes')

      const offer = getOffer(page, baseLocale)

      await offer.getByRole('link', { name: m.nav_upgrade_premium() }).click()

      await expect(page).toHaveURL(/\/pricing$/u)
      await expect(offer).toBeVisible()
    })
  })

  test('closes for good', async ({ page }) => {
    await page.goto('/')

    const offer = getOffer(page, baseLocale)

    await closeBanner({ banner: offer, locale: baseLocale })
    await page.reload()

    await expect(page.getByRole('banner')).toBeVisible()
    await expect(offer).toBeHidden()
  })

  test('gives way to the language suggestion, then comes back', async ({
    page,
    context
  }) => {
    await context.clearCookies({ name: COOKIE_LOCALE_BANNER_DISMISSED_KEY })
    await page.goto(localizePathname('/', E2E_ENGLISH_LOCALE))

    const offer = getOffer(page, E2E_ENGLISH_LOCALE)
    const suggestion = page.getByRole('status').filter({
      hasText: m.locale_banner_available(
        { language: getLocaleDisplayName(baseLocale, E2E_ENGLISH_LOCALE) },
        { locale: E2E_ENGLISH_LOCALE }
      )
    })

    await expect(suggestion).toBeVisible()
    await expect(offer).toBeHidden()

    await closeBanner({
      banner: suggestion,
      locale: E2E_ENGLISH_LOCALE
    })

    await expect(offer).toBeVisible()
  })

  test.describe('a Premium', () => {
    test.use({ storageState: resolveStorageStatePath('premium') })

    test('never sees it', async ({ page }) => {
      await page.goto('/memes')

      await expect(page.getByRole('banner')).toBeVisible()
      await expect(getOffer(page, baseLocale)).toBeHidden()
    })
  })
})
