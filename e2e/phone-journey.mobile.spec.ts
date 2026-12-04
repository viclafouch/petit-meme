import { z } from 'zod'
import { expect } from '@playwright/test'
import { COOKIE_ALGOLIA_USER_TOKEN_KEY } from '~/constants/cookie'
import { HTTP_STATUS } from '~/constants/http'
import { m } from '~/paraglide/messages'
import {
  AI_SEARCH_PATH,
  AI_SEARCH_RESULTS_TIMEOUT_MS,
  getPromptField,
  submitPrompt
} from './ai-search'
import { E2E_NAMED_MEMES, E2E_UNIQUE_SEARCH_WORD } from './content'
import { E2E_ALGOLIA_ORIGIN, resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { getFirstMemeCardLink, getMemeLink, getMemeCardLinks } from './library'
import { readVideoDuration } from './video'

const PLAYABLE_MEME_PATHNAME = `/memes/${E2E_NAMED_MEMES.mostViewed.id}`

const LIBRARY_PATHNAME = '/memes/category/all'

const FAR_DOWN_CARD_INDEX = 19

const REELS_EXPORT_PANEL_MODULE_PATTERN =
  /\/assets\/meme-export-panel-[\w-]{8}\.js$/u

const ALGOLIA_INSIGHTS_EVENTS_URL = new URL('/1/events', E2E_ALGOLIA_ORIGIN)
  .href

const ALGOLIA_INSIGHTS_BODY_SCHEMA = z.object({
  events: z.array(
    z.object({ eventType: z.string(), objectIDs: z.array(z.string()) })
  )
})

test.describe('the phone journey', () => {
  test('the tab bar is the way to the library on a phone', async ({ page }) => {
    await page.goto('/')

    const tabBar = page.getByTestId('tab-bar')
    const memesLink = tabBar.getByRole('link', {
      name: m.nav_memes(),
      exact: true
    })

    await expect(
      tabBar.getByRole('link', { name: m.nav_home(), exact: true })
    ).toHaveAttribute('aria-current', 'page')

    await memesLink.click()

    await expect(page).toHaveURL('/memes/category/all')
    await expect(memesLink).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('contentinfo')).toBeHidden()
  })

  test('the Reels tab opens the feed, and the tab bar leads back out', async ({
    page
  }) => {
    await page.goto('/')

    const tabBar = page.getByTestId('tab-bar')
    const reelsLink = tabBar.getByRole('link', {
      name: m.nav_reels(),
      exact: true
    })

    await reelsLink.click()

    await expect(page).toHaveURL('/reels')
    await expect(reelsLink).toHaveAttribute('aria-current', 'page')
    await expect(
      page.getByRole('feed', { name: m.meme_video_feed() })
    ).toBeVisible()

    await tabBar.getByRole('link', { name: m.nav_home(), exact: true }).click()

    await expect(page).toHaveURL('/')
  })

  test('the Reels feed recovers from a module that failed to load once', async ({
    page
  }) => {
    await page.goto('/')
    await expect(
      page.getByRole('region', { name: /^Notifications/u })
    ).toBeAttached()

    let hasFailedAModule = false

    await page.route(REELS_EXPORT_PANEL_MODULE_PATTERN, (route) => {
      if (hasFailedAModule) {
        return route.fallback()
      }

      hasFailedAModule = true

      return route.fulfill({ status: HTTP_STATUS.SERVICE_UNAVAILABLE })
    })

    const tabBar = page.getByTestId('tab-bar')

    await tabBar.getByRole('link', { name: m.nav_reels(), exact: true }).click()

    await expect(page).toHaveURL('/reels')
    await expect(
      page.getByRole('feed', { name: m.meme_video_feed() })
    ).toBeFocused()
    await tabBar.getByRole('link', { name: m.nav_home(), exact: true }).click()
    await expect(page).toHaveURL('/')
    expect(hasFailedAModule).toBe(true)
  })

  test('the search tab finds a Meme by its title', async ({ page }) => {
    await page.goto('/')

    const searchDrawer = page.getByRole('dialog', { name: m.nav_search() })

    await repeatUntilVisible(() => {
      return page
        .getByTestId('tab-bar')
        .getByRole('button', { name: m.nav_search(), exact: true })
        .click()
    }, searchDrawer)

    await searchDrawer
      .getByRole('searchbox', { name: m.search_label() })
      .fill('cookie')
    await searchDrawer
      .getByRole('region', { name: m.search_group_memes() })
      .getByRole('button')
      .filter({ hasText: E2E_NAMED_MEMES.mostViewed.title })
      .click()

    await expect(page).toHaveURL(PLAYABLE_MEME_PATHNAME)
    await expect(searchDrawer).toBeHidden()
  })

  test('the search tab shows every result of what was typed', async ({
    page
  }) => {
    await page.goto('/')

    const searchSheet = page.getByRole('dialog', { name: m.nav_search() })

    await repeatUntilVisible(() => {
      return page
        .getByTestId('tab-bar')
        .getByRole('button', { name: m.nav_search(), exact: true })
        .click()
    }, searchSheet)

    const searchField = searchSheet.getByRole('searchbox', {
      name: m.search_label()
    })

    await searchField.fill(E2E_UNIQUE_SEARCH_WORD)
    await searchField.press('Enter')

    await expect(page).toHaveURL(
      `/memes/category/all?query=${E2E_UNIQUE_SEARCH_WORD}`
    )
    await expect(searchSheet).toBeHidden()
    await expect(getMemeLink(page, E2E_NAMED_MEMES.searchTarget)).toBeVisible()
  })

  test('a Visitor signs in from the account tab', async ({ page }) => {
    await page.goto('/')

    const accountDrawer = page.getByRole('dialog', { name: m.nav_account() })

    await repeatUntilVisible(() => {
      return page
        .getByTestId('tab-bar')
        .getByRole('button', { name: m.nav_account(), exact: true })
        .click()
    }, accountDrawer)

    await expect(
      accountDrawer
        .getByRole('navigation', { name: m.nav_legal() })
        .getByRole('link', { name: m.footer_privacy() })
    ).toBeVisible()

    await accountDrawer
      .getByRole('button', { name: m.nav_sign_in(), exact: true })
      .click()

    await expect(accountDrawer).toBeHidden()
    await expect(page.getByRole('dialog').getByRole('tabpanel')).toBeVisible()
  })

  test('a tap on a Meme opens its page, and back returns to the same spot in the list', async ({
    page
  }) => {
    await page.goto(LIBRARY_PATHNAME)

    // oxlint-disable-next-line playwright/no-nth-methods -- a Meme far down the first page, clear of the end of the list where the next page starts loading
    const lastPlayLink = getMemeCardLinks(page).nth(FAR_DOWN_CARD_INDEX)
    const memePathname = await lastPlayLink.getAttribute('href')

    await lastPlayLink.scrollIntoViewIfNeeded()

    const listScrollY = await page.evaluate(() => {
      return window.scrollY
    })

    expect(listScrollY).toBeGreaterThan(0)

    await lastPlayLink.tap()

    await expect(page).toHaveURL(memePathname ?? '')
    await expect(page.getByTestId('meme-video-player')).toBeVisible()

    await page.goBack()

    await expect(page).toHaveURL(LIBRARY_PATHNAME)
    await expect
      .poll(() => {
        return page.evaluate(() => {
          return window.scrollY
        })
      })
      .toBe(listScrollY)
  })

  test('a tap on a Meme tells Algolia which Meme was clicked', async ({
    page,
    baseURL
  }) => {
    await page.context().addCookies([
      {
        name: COOKIE_ALGOLIA_USER_TOKEN_KEY,
        value: 'e2e-phone',
        url: baseURL
      }
    ])
    await page.goto(LIBRARY_PATHNAME)

    const firstPlayLink = getFirstMemeCardLink(page)
    const memePathname = await firstPlayLink.getAttribute('href')
    const memeId = memePathname?.split('/').at(-1)

    const clickEventRequest = page.waitForRequest((request) => {
      if (!request.url().startsWith(ALGOLIA_INSIGHTS_EVENTS_URL)) {
        return false
      }

      const { events } = ALGOLIA_INSIGHTS_BODY_SCHEMA.parse(
        request.postDataJSON()
      )

      return events.some((event) => {
        return (
          event.eventType === 'click' &&
          memeId !== undefined &&
          event.objectIDs.includes(memeId)
        )
      })
    })

    await firstPlayLink.tap()

    await clickEventRequest
    await expect(page).toHaveURL(memePathname ?? '')
  })

  test('a Meme page loads its Video on Safari', async ({ page }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const video = page.getByTestId('meme-video')

    await expect
      .poll(() => {
        return readVideoDuration(video)
      })
      .toBeGreaterThan(0)
  })
})

test.describe('the phone journey of a User', () => {
  test.use({ storageState: resolveStorageStatePath('premium') })

  test('a User reaches the settings from the account tab', async ({ page }) => {
    await page.goto('/')

    const accountTab = page
      .getByTestId('tab-bar')
      .getByRole('button', { name: m.nav_account(), exact: true })
    const accountDrawer = page.getByRole('dialog', { name: m.nav_account() })

    await repeatUntilVisible(() => {
      return accountTab.click()
    }, accountDrawer)

    await accountDrawer
      .getByRole('link', { name: m.nav_settings(), exact: true })
      .click()

    await expect(page).toHaveURL('/settings')
    await expect(accountDrawer).toBeHidden()
    await expect(accountTab).toHaveAttribute('data-current', '')
  })
})

test.describe('the phone journey of a Premium on the AI search', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearchPremium') })

  test('a Meme opened from the AI search results hands the results back', async ({
    page
  }) => {
    await page.goto(AI_SEARCH_PATH)
    await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)

    const resultLink = getMemeLink(page, E2E_NAMED_MEMES.searchTarget)

    await expect(resultLink).toBeVisible({
      timeout: AI_SEARCH_RESULTS_TIMEOUT_MS
    })

    await getFirstMemeCardLink(page).tap()

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: E2E_NAMED_MEMES.searchTarget.title,
        exact: true
      })
    ).toBeVisible()

    await page.goBack()

    await expect(resultLink).toBeVisible()
    await expect(getPromptField(page)).toHaveValue(E2E_UNIQUE_SEARCH_WORD)
  })
})
