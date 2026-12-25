import { expect, type Page } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { m } from '~/paraglide/messages'
import { type Locale, locales } from '~/paraglide/runtime'
import { E2E_CATEGORIES, E2E_NAMED_MEMES, localizeE2eMeme } from './content'
import { E2E_BUNNY_IMAGES_ORIGIN } from './env'
import { test } from './fixtures'
import { expectMemePage, getMemeLink } from './library'
import { E2E_LOCALE } from './locales'
import { localizePathname } from './urls'
import { readVideoCurrentTime } from './video'

const PLAYABLE_MEME = E2E_NAMED_MEMES.mostViewed
const PLAYABLE_MEME_CATEGORY = E2E_CATEGORIES.chats
const PLAYABLE_MEME_KEYWORD = 'cookie'
const PLAYABLE_MEME_PATHNAME = `/memes/${PLAYABLE_MEME.id}`
const PLAYABLE_MEME_POSTER_URL = `${E2E_BUNNY_IMAGES_ORIGIN}/${PLAYABLE_MEME.bunnyId}/first-frame.webp`
const AUDIO_LANGUAGE_LABEL = m.meme_audio_language({
  language: m.meme_content_locale_FR()
})

const SEARCH_ADDRESS_PATTERN = /[&?;]query=|query%3D/iu

type GetKeywordButtonParams = {
  keyword: string
  locale: Locale
}

const getKeywordButton = (
  page: Page,
  { keyword, locale }: GetKeywordButtonParams
) => {
  return page
    .getByRole('list', { name: m.meme_related_searches({}, { locale }) })
    .getByRole('button', { name: keyword, exact: true })
}

test.describe('a Meme page', () => {
  test('opens on its title, its description and its language', async ({
    page
  }) => {
    const response = await page.goto(PLAYABLE_MEME_PATHNAME)

    expect(response?.status()).toBe(HTTP_STATUS.OK)
    await expectMemePage(page, PLAYABLE_MEME)
    await expect(
      page.getByText(AUDIO_LANGUAGE_LABEL, { exact: true })
    ).toBeVisible()
  })

  test('a category of the Meme opens its category page', async ({ page }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    await page
      .getByRole('list', { name: m.meme_categories_label() })
      .getByRole('link', { name: PLAYABLE_MEME_CATEGORY.title, exact: true })
      .click()

    await expect(page).toHaveURL(
      `/memes/category/${PLAYABLE_MEME_CATEGORY.slug}`
    )
  })

  test('a keyword of the Meme searches the library for it, without loading a new page', async ({
    page
  }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)
    await page.evaluate(() => {
      document.documentElement.dataset.sameDocument = ''
    })

    await getKeywordButton(page, {
      keyword: PLAYABLE_MEME_KEYWORD,
      locale: E2E_LOCALE
    }).click()

    await expect(page).toHaveURL(
      `/memes/category/all?query=${PLAYABLE_MEME_KEYWORD}`
    )
    await expect(getMemeLink(page, PLAYABLE_MEME)).toBeVisible()
    const isSameDocument = await page.evaluate(() => {
      return 'sameDocument' in document.documentElement.dataset
    })
    expect(isSameDocument).toBe(true)
  })

  test('its HTML spells no search address', async ({ request }) => {
    const response = await request.get(PLAYABLE_MEME_PATHNAME)
    const html = await response.text()

    expect(html).toContain(PLAYABLE_MEME_KEYWORD)
    expect(html).not.toMatch(SEARCH_ADDRESS_PATTERN)
  })

  test('the player carries the Video of the Meme and plays it on its own', async ({
    page
  }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const player = page.getByTestId('meme-video-player')
    const video = player.getByTestId('meme-video')

    await expect(player.getByTestId('meme-poster')).toHaveAttribute(
      'src',
      PLAYABLE_MEME_POSTER_URL
    )
    await expect(
      player.getByRole('button', { name: m.meme_pause_video(), exact: true })
    ).toBeVisible()
    await expect
      .poll(() => {
        return readVideoCurrentTime(video)
      })
      .toBeGreaterThan(0)
  })
})

test.describe('a Meme page without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  for (const locale of locales) {
    test(`a keyword searches the library of its language (${locale})`, async ({
      page
    }) => {
      const meme = E2E_NAMED_MEMES.universal
      const { title, keywords } = localizeE2eMeme(meme, locale)
      const [keyword = ''] = keywords
      await page.goto(localizePathname(`/memes/${meme.id}`, locale))

      await getKeywordButton(page, { keyword, locale }).click()

      await expect(page).toHaveURL(
        `${localizePathname('/memes/category/all', locale)}?query=${keyword}`
      )
      await expect(
        page.getByRole('link', { name: title, exact: true })
      ).toBeVisible()
    })
  }
})
