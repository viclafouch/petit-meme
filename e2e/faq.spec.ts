import { expect } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { m } from '~/paraglide/messages'
import { getFaqItems } from '~/routes/_public__root/_default/faq/-lib/faq-items'
import { test } from './fixtures'
import { E2E_ENGLISH_LOCALE } from './locales'
import { localizePathname } from './urls'

test.describe('the FAQ page', () => {
  test(`answers every question in its own language (${E2E_ENGLISH_LOCALE})`, async ({
    page
  }) => {
    const locale = E2E_ENGLISH_LOCALE
    const response = await page.goto(localizePathname('/faq', locale))

    expect(response?.status()).toBe(HTTP_STATUS.OK)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: m.faq_title({}, { locale })
      })
    ).toBeVisible()

    await expect(
      page.getByRole('main').getByRole('heading', { level: 2 })
    ).toHaveText(
      getFaqItems(locale).map((item) => {
        return item.question
      })
    )
  })
})
