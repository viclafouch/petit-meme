import { expect, type Page } from '@playwright/test'
import { m } from '~/paraglide/messages'
import type { Locale } from '~/paraglide/runtime'
import type { E2eMeme } from './content'
import { expectVisibleAfterReload, repeatUntilVisible } from './hydration'
import { E2E_LOCALE } from './locales'

const TITLE_SLOT = '\u0000'

export const buildNamedMemeActionPattern = (
  message: (inputs: { title: string }) => string
) => {
  const [prefix = ''] = message({ title: TITLE_SLOT }).split(TITLE_SLOT)

  return new RegExp(`^${RegExp.escape(prefix)}`, 'u')
}

export const getMemeList = (page: Page, locale: Locale = E2E_LOCALE) => {
  return page.getByRole('list', {
    name: m.meme_list_label({}, { locale }),
    exact: true
  })
}

export const getMemeCardLinks = (page: Page, locale: Locale = E2E_LOCALE) => {
  return getMemeList(page, locale).getByRole('link')
}

export const getMemeLink = (page: Page, meme: E2eMeme) => {
  return page.getByRole('link', { name: meme.title, exact: true })
}

export const getFirstMemeCardLink = (page: Page) => {
  // oxlint-disable-next-line playwright/no-nth-methods -- any Meme of the list will do: the first one is the one a Visitor reaches first
  return getMemeCardLinks(page).first()
}

const getReels = (page: Page) => {
  return page
    .getByRole('feed', { name: m.meme_video_feed() })
    .getByRole('article')
}

export const getReelAt = (page: Page, index: number) => {
  // oxlint-disable-next-line playwright/no-nth-methods -- Reels is a feed: the order of its articles is the behaviour under test
  return getReels(page).nth(index)
}

export const expectMemePage = async (
  page: Page,
  { title, description }: Pick<E2eMeme, 'title' | 'description'>
) => {
  await expect(
    page.getByRole('heading', { level: 1, name: title, exact: true })
  ).toBeVisible()
  await expect(page.getByText(description)).toBeVisible()
}

export const bookmarkCurrentMeme = async (page: Page) => {
  const bookmarkedButton = page.getByRole('button', {
    name: m.meme_bookmarked(),
    pressed: true
  })

  await repeatUntilVisible(() => {
    return page
      .getByRole('button', { name: m.meme_bookmark(), pressed: false })
      .click()
  }, bookmarkedButton)

  await expectVisibleAfterReload(page, bookmarkedButton)
}
