import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { baseLocale, locales, type Locale } from '~/paraglide/runtime'
import { test } from './fixtures'
import { localizePathname } from './urls'

const LEGAL_PATHNAMES = [
  '/dmca',
  '/mentions-legales',
  '/privacy',
  '/terms-of-use'
] as const satisfies readonly `/${string}`[]

const MARKDOWN_TITLE_PATTERN = /^# (.+)$/mu

const readMarkdownTitle = (
  pathname: (typeof LEGAL_PATHNAMES)[number],
  locale: Locale
) => {
  const markdown = readFileSync(
    `src/server/legal/${locale}${pathname}.md`,
    'utf8'
  )
  const title = MARKDOWN_TITLE_PATTERN.exec(markdown)?.[1]

  if (!title) {
    throw new Error(
      `src/server/legal/${locale}${pathname}.md carries no title.`
    )
  }

  return title
}

test.describe('the legal pages', () => {
  for (const locale of locales) {
    const localeName = locale === baseLocale ? `${locale}, base` : locale

    for (const pathname of LEGAL_PATHNAMES) {
      test(`${pathname} answers in its own words (${localeName})`, async ({
        page
      }) => {
        const response = await page.goto(localizePathname(pathname, locale))

        expect(response?.status()).toBe(HTTP_STATUS.OK)
        await expect(
          page.getByRole('heading', {
            level: 1,
            name: readMarkdownTitle(pathname, locale),
            exact: true
          })
        ).toBeVisible()
      })
    }
  }
})
