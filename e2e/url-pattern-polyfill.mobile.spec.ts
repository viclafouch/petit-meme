import { expect } from '@playwright/test'
import { ALL_CATEGORY_SLUG } from '~/constants/meme'
import { m } from '~/paraglide/messages'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { E2E_ENGLISH_LOCALE } from './locales'
import { localizePathname } from './urls'

const POLYFILL_CHUNK_PATTERN = /\/assets\/urlpattern-polyfill-[\w-]{8}\.js$/u

const IN_ENGLISH = { locale: E2E_ENGLISH_LOCALE } as const

test.describe('a phone without URLPattern', () => {
  test('loads the polyfill, then hydrates the page in its own language', async ({
    page
  }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(globalThis, 'URLPattern')
    })

    await Promise.all([
      page.waitForResponse(POLYFILL_CHUNK_PATTERN),
      page.goto(
        localizePathname(
          `/memes/category/${ALL_CATEGORY_SLUG}`,
          E2E_ENGLISH_LOCALE
        )
      )
    ])

    const accountDrawer = page.getByRole('dialog', {
      name: m.nav_account({}, IN_ENGLISH)
    })

    await repeatUntilVisible(() => {
      return page
        .getByTestId('tab-bar')
        .getByRole('button', {
          name: m.nav_account({}, IN_ENGLISH),
          exact: true
        })
        .click()
    }, accountDrawer)
    await expect(
      accountDrawer.getByRole('button', {
        name: m.nav_sign_in({}, IN_ENGLISH),
        exact: true
      })
    ).toBeVisible()
  })
})
