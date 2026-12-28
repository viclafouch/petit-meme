import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import { expect, type Page } from '@playwright/test'
import { COOKIE_ALGOLIA_USER_TOKEN_KEY } from '~/constants/cookie'
import { HTTP_STATUS } from '~/constants/http'
import { m } from '~/paraglide/messages'
import { AI_SEARCH_PATH, getPromptField, submitPrompt } from './ai-search'
import { E2E_NAMED_MEMES, E2E_UNIQUE_SEARCH_WORD } from './content'
import { E2E_ALGOLIA_ORIGIN, resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilNavigated, repeatUntilVisible } from './hydration'
import { getFirstMemeCardLink, getMemeLink, getMemeCardLinks } from './library'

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

const SERVER_FUNCTION_PATTERN = '**/_serverFn/**'

const SLOW_ANSWER_MS = 1000

const SEARCH_PATHNAME = '/memes/search'

const getSearchField = (page: Page) => {
  return page
    .getByRole('main')
    .getByRole('searchbox', { name: m.search_label() })
}

const getSearchTab = (page: Page) => {
  return page
    .getByTestId('tab-bar')
    .getByRole('link', { name: m.nav_search(), exact: true })
}

const openSearch = async (page: Page) => {
  await getSearchTab(page).click()
  await expect(page).toHaveURL(SEARCH_PATHNAME)
}

const typeSearch = async (page: Page, query: string) => {
  await repeatUntilNavigated(
    () => {
      return getSearchField(page).fill(query)
    },
    { page, from: SEARCH_PATHNAME }
  )
  await expect(page).toHaveURL(`${SEARCH_PATHNAME}?query=${query}`)
}

const getSuggestedMeme = (page: Page, title: string) => {
  return page
    .getByRole('region', { name: m.search_group_memes() })
    .getByRole('button')
    .filter({ hasText: title })
}

const getLogoLink = (page: Page) => {
  return page.getByRole('link', { name: m.common_logo_alt(), exact: true })
}

const openAccountDrawer = async (page: Page) => {
  const accountDrawer = page.getByRole('dialog', { name: m.nav_account() })

  await repeatUntilVisible(() => {
    return page
      .getByTestId('tab-bar')
      .getByRole('button', { name: m.nav_account(), exact: true })
      .click()
  }, accountDrawer)

  return accountDrawer
}

test.describe('the phone journey', () => {
  test('the tab bar is the way to the library on a phone', async ({ page }) => {
    await page.goto('/')

    const tabBar = page.getByTestId('tab-bar')
    const memesLink = tabBar.getByRole('link', {
      name: m.nav_memes(),
      exact: true
    })

    await memesLink.click()

    await expect(page).toHaveURL('/memes/category/all')
    await expect(memesLink).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('contentinfo')).toBeHidden()
  })

  test('the Reels tab opens the feed, and the logo leads back out', async ({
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

    await getLogoLink(page).click()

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
    await getLogoLink(page).click()
    await expect(page).toHaveURL('/')
    expect(hasFailedAModule).toBe(true)
  })

  test('going back closes the account drawer', async ({ page }) => {
    await page.goto('/')
    await openSearch(page)

    const accountDrawer = await openAccountDrawer(page)

    await page.goBack()

    await expect(page).toHaveURL('/')
    await expect(accountDrawer).toBeHidden()
  })

  test('going back closes the sign-in dialog', async ({ page }) => {
    await page.goto('/')
    await openSearch(page)

    const accountDrawer = await openAccountDrawer(page)

    await accountDrawer
      .getByRole('button', { name: m.nav_sign_in(), exact: true })
      .click()

    const signInPanel = page.getByRole('dialog').getByRole('tabpanel')

    await expect(signInPanel).toBeVisible()

    await page.goBack()

    await expect(page).toHaveURL('/')
    await expect(signInPanel).toBeHidden()
  })

  test('a Visitor signs in from the account tab', async ({ page }) => {
    await page.goto('/')

    const accountDrawer = await openAccountDrawer(page)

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
})

test.describe('the phone search', () => {
  test('a Meme opened from the search hands the search back', async ({
    page
  }) => {
    await page.goto('/')
    await openSearch(page)
    await typeSearch(page, 'cookie')
    await getSuggestedMeme(page, E2E_NAMED_MEMES.mostViewed.title).click()
    await expect(page).toHaveURL(PLAYABLE_MEME_PATHNAME)

    await page.goBack()

    await expect(page).toHaveURL(`${SEARCH_PATHNAME}?query=cookie`)
    await expect(getSearchField(page)).toHaveValue('cookie')
    await expect(getSearchField(page)).not.toBeFocused()
    await expect(
      getSuggestedMeme(page, E2E_NAMED_MEMES.mostViewed.title)
    ).toBeVisible()
  })

  test('the search tab is ready to type in, and typing adds no step on the way back', async ({
    page
  }) => {
    await page.goto('/')
    await openSearch(page)

    await expect(getSearchTab(page)).toHaveAttribute('aria-current', 'page')
    await expect(getSearchField(page)).toBeFocused()

    await typeSearch(page, 'cookie')
    await page.goBack()

    await expect(page).toHaveURL('/')
  })

  test('the search never says that nothing matches before it knows', async ({
    page
  }) => {
    await page.goto('/')
    await openSearch(page)

    const trending = page.getByRole('region', {
      name: m.search_group_trending()
    })

    await expect(trending).toBeVisible()

    const answer = Promise.withResolvers<null>()

    await page.route(SERVER_FUNCTION_PATTERN, async (route) => {
      await answer.promise
      await route.fallback()
    })
    await typeSearch(page, 'cookie')

    await expect(trending).toBeVisible()
    await expect(page.getByText(m.search_ai_no_match())).toBeHidden()

    answer.resolve(null)

    await expect(
      getSuggestedMeme(page, E2E_NAMED_MEMES.mostViewed.title)
    ).toBeVisible()
  })

  test('a tab tapped right after typing opens, even on a slow network', async ({
    page
  }) => {
    await page.goto('/')
    await openSearch(page)
    await typeSearch(page, 'cookie')
    await page.route(SERVER_FUNCTION_PATTERN, async (route) => {
      await delay(SLOW_ANSWER_MS)
      await route.fallback()
    })

    await getSearchField(page).fill('cook')
    await page
      .getByTestId('tab-bar')
      .getByRole('link', { name: m.nav_memes(), exact: true })
      .click()

    await expect(
      page.getByRole('heading', { level: 1, name: m.meme_all_memes() })
    ).toBeVisible()
    await expect(page).toHaveURL(LIBRARY_PATHNAME)
  })

  test('every result of a search hands the search back, however fast it was typed', async ({
    page
  }) => {
    await page.goto('/')
    await openSearch(page)

    await getSearchField(page).fill(E2E_UNIQUE_SEARCH_WORD)
    await getSearchField(page).press('Enter')

    await expect(page).toHaveURL(
      `${LIBRARY_PATHNAME}?query=${E2E_UNIQUE_SEARCH_WORD}`
    )
    await expect(getMemeLink(page, E2E_NAMED_MEMES.searchTarget)).toBeVisible()

    await page.goBack()

    await expect(page).toHaveURL(
      `${SEARCH_PATHNAME}?query=${E2E_UNIQUE_SEARCH_WORD}`
    )
    await expect(getSearchField(page)).toHaveValue(E2E_UNIQUE_SEARCH_WORD)
  })

  test('the search tab picks up the search of the results on screen', async ({
    page
  }) => {
    await page.goto(`${LIBRARY_PATHNAME}?query=${E2E_UNIQUE_SEARCH_WORD}`)
    await getSearchTab(page).click()

    await expect(getSearchField(page)).toHaveValue(E2E_UNIQUE_SEARCH_WORD)

    await repeatUntilVisible(
      () => {
        return page
          .getByRole('button', { name: m.search_clear(), exact: true })
          .click()
      },
      page.getByRole('region', { name: m.search_group_trending() })
    )

    await expect(page).toHaveURL(SEARCH_PATHNAME)
    await expect(getSearchField(page)).toHaveValue('')
  })

  test('a search that failed says so, and never that nothing matches', async ({
    page
  }) => {
    await page.goto('/')
    await openSearch(page)
    await page.route(SERVER_FUNCTION_PATTERN, (route) => {
      return route.abort()
    })
    await typeSearch(page, 'cookie')

    await expect(
      page.getByRole('main').getByText(m.error_search_timeout())
    ).toBeVisible()
    await expect(page.getByText(m.search_ai_no_match())).toBeHidden()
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

    await expect(resultLink).toBeVisible()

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
