import { expect, type Page } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { FREE_CAPS } from '~/helpers/cap'
import { m } from '~/paraglide/messages'
import {
  AI_SEARCH_PATH,
  getPromptField,
  getSubmitButton,
  submitPrompt
} from './ai-search'
import { getAuthDialogSignInButton } from './auth-flows'
import { E2E_NAMED_MEMES, E2E_UNIQUE_SEARCH_WORD } from './content'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { getMemeLink } from './library'
import {
  holdServerFunctionCall,
  matchIsServerFunctionRequest,
  repeat,
  sendServerFunctionCallsAtOnce,
  SERVER_FUNCTION_URL_PATTERN
} from './server-functions'

const UNANSWERABLE_PROMPT = 'zzzzqqqqxxxx'
const CONCURRENT_SEARCH_COUNT = FREE_CAPS.aiSearch * 2

const getQuotaCounter = (page: Page) => {
  return page.getByRole('status').filter({ hasText: /restante/u })
}

const getSearchRegion = (page: Page) => {
  return page.getByRole('region', { name: m.ai_search_title() })
}

const getSearchStatus = (page: Page) => {
  return getSearchRegion(page).getByRole('status')
}

const holdAiSearchAnswer = async (page: Page) => {
  const answer = Promise.withResolvers<null>()

  await page.route(SERVER_FUNCTION_URL_PATTERN, async (route) => {
    if (matchIsServerFunctionRequest(route.request())) {
      await answer.promise
    }

    await route.fallback()
  })

  return () => {
    answer.resolve(null)
  }
}

const expectRemainingSearches = async (page: Page, count: number) => {
  await expect(getQuotaCounter(page)).toHaveText(
    m.ai_search_remaining_searches({ count })
  )
}

test.describe('a free User with searches left', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearch') })

  test('searches, gets Memes, and spends one of their three searches', async ({
    page
  }) => {
    await page.goto(AI_SEARCH_PATH)

    await expect(
      page.getByRole('heading', { level: 1, name: m.ai_search_title() })
    ).toBeVisible()
    await expectRemainingSearches(page, FREE_CAPS.aiSearch)

    await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)

    await expect(getMemeLink(page, E2E_NAMED_MEMES.searchTarget)).toBeVisible()
    await expect(getSearchStatus(page)).toHaveText(
      m.ai_search_result_count({ count: 1 })
    )
    await expectRemainingSearches(page, FREE_CAPS.aiSearch - 1)

    await page.reload()

    await expectRemainingSearches(page, FREE_CAPS.aiSearch - 1)
  })
})

test.describe('a free User who sends several searches at once', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearchConcurrent') })

  test('gets their three searches and not one more', async ({ page }) => {
    await page.goto(AI_SEARCH_PATH)
    await expectRemainingSearches(page, FREE_CAPS.aiSearch)

    const call = await holdServerFunctionCall(page, () => {
      return submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)
    })
    const statuses = await sendServerFunctionCallsAtOnce({
      page,
      call,
      bodies: repeat(call.body, CONCURRENT_SEARCH_COUNT),
      clientIp: 'e2e-ai-search-concurrent'
    })

    expect(statuses).toStrictEqual([
      ...repeat(HTTP_STATUS.OK, FREE_CAPS.aiSearch),
      ...repeat(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        CONCURRENT_SEARCH_COUNT - FREE_CAPS.aiSearch
      )
    ])

    await page.reload()

    await expectRemainingSearches(page, 0)
  })
})

test.describe('a free User whose search finds nothing', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearchNoResults') })

  test('is asked to rephrase rather than left with an empty screen', async ({
    page
  }) => {
    await page.goto(AI_SEARCH_PATH)

    await expect(getQuotaCounter(page)).toHaveText(
      m.ai_search_remaining_searches({ count: FREE_CAPS.aiSearch })
    )

    await submitPrompt(page, UNANSWERABLE_PROMPT)

    await expect(
      getSearchRegion(page)
        .getByRole('paragraph')
        .filter({ hasText: m.ai_search_no_results() })
    ).toBeVisible()
  })
})

test.describe('a free User whose search never reaches the server', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearch') })

  test('is told the search failed and gets their form back', async ({
    page
  }) => {
    await page.goto(AI_SEARCH_PATH)

    await expect(getQuotaCounter(page)).toBeVisible()

    await page.route(SERVER_FUNCTION_URL_PATTERN, (route) => {
      return route.abort()
    })

    await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)

    await expect(page.getByText(m.ai_search_error_generic())).toBeVisible()
    await expect(page.getByText(m.ai_search_analyzing())).toBeHidden()
  })
})

test.describe('a free User whose monthly searches are spent', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearchCapped') })

  test('is offered Premium instead of a search', async ({ page }) => {
    await page.goto(AI_SEARCH_PATH)

    await expect(getQuotaCounter(page)).toHaveText(
      m.ai_search_remaining_searches({ count: 0 })
    )

    await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)

    const dialog = page.getByRole('dialog', {
      name: m.ai_search_upsell_title()
    })

    await expect(dialog).toBeVisible()
    await expect(page.getByText(m.ai_search_analyzing())).toBeHidden()

    await dialog.getByRole('link', { name: m.nav_upgrade_premium() }).click()

    await expect(page).toHaveURL('/pricing')
  })
})

test.describe('a Premium who is past the free cap', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearchPremium') })

  test('searches without a counter and without a cap', async ({ page }) => {
    await page.goto(AI_SEARCH_PATH)

    await expect(getSubmitButton(page)).toBeEnabled()
    await expect(getQuotaCounter(page)).toBeHidden()

    await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)

    await expect(getMemeLink(page, E2E_NAMED_MEMES.searchTarget)).toBeVisible()
    await expect(
      page.getByRole('dialog', { name: m.ai_search_upsell_title() })
    ).toBeHidden()
  })
})

test.describe('a Premium whose answer takes a while', () => {
  test.use({ storageState: resolveStorageStatePath('aiSearchPremium') })

  test('sees the wait advance, then the results as soon as they are ready', async ({
    page
  }) => {
    await page.goto(AI_SEARCH_PATH)

    const releaseAnswer = await holdAiSearchAnswer(page)
    const lastStage = page.getByText(m.ai_search_stage_search())

    await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)

    await expect(getSearchStatus(page)).toHaveText(m.ai_search_analyzing())
    await expect(lastStage).toBeVisible()

    releaseAnswer()

    await expect(getMemeLink(page, E2E_NAMED_MEMES.searchTarget)).toBeVisible()
    await expect(lastStage).toBeHidden()
    await expect(getSearchStatus(page)).toHaveText(
      m.ai_search_result_count({ count: 1 })
    )
  })

  test('searches again from the results', async ({ page }) => {
    await page.goto(AI_SEARCH_PATH)

    const firstResult = getMemeLink(page, E2E_NAMED_MEMES.searchTarget)

    await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)

    await expect(firstResult).toBeVisible()

    await submitPrompt(page, UNANSWERABLE_PROMPT)

    await expect(getSearchStatus(page)).toHaveText(m.ai_search_no_results())
    await expect(firstResult).toBeHidden()
  })
})

test.describe('an anonymous Visitor', () => {
  test('is sent to sign in, keeps their prompt, and is refused an empty one', async ({
    page
  }) => {
    await page.goto(AI_SEARCH_PATH)

    const dialog = page.getByRole('dialog')

    await repeatUntilVisible(async () => {
      await submitPrompt(page, E2E_UNIQUE_SEARCH_WORD)
    }, dialog)

    await expect(getAuthDialogSignInButton(page)).toBeVisible()
    await expect(page.getByText(m.ai_search_analyzing())).toBeHidden()

    await page.keyboard.press('Escape')
    await page.reload()

    await expect(getPromptField(page)).toHaveValue(E2E_UNIQUE_SEARCH_WORD)

    await getPromptField(page).fill('')
    await getSubmitButton(page).click()

    await expect(dialog).toBeHidden()
  })
})
