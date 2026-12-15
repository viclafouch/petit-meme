import { expect } from '@playwright/test'
import { EXPORT_BUDGET_RULES } from '~/constants/export-budget'
import { prismaClient } from '~/db/client.server'
import { EXPORT_BUDGET_KEYS } from '~/helpers/export-budget'
import { m } from '~/paraglide/messages'
import { getAuthDialogSignInButton } from './auth-flows'
import { E2E_NAMED_MEMES } from './content'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'

const EXPORTABLE_MEME_PATHNAME = `/memes/${E2E_NAMED_MEMES.mostViewed.id}`

const DELAY_PLACEHOLDER = '{delay}'

const [SIGN_IN_REQUIRED_MESSAGE_START = ''] = m
  .error_export_sign_in_required({ delay: DELAY_PLACEHOLDER })
  .split(DELAY_PLACEHOLDER)

const spendTheVisitorBurst = async (testId: string) => {
  const now = new Date()
  const { maxPerBurst } = EXPORT_BUDGET_RULES.visitor

  await prismaClient.exportBudget.create({
    data: {
      key: EXPORT_BUDGET_KEYS.visitor(`e2e-${testId}`),
      windowStartedAt: now,
      count: maxPerBurst,
      burstStartedAt: now,
      burstCount: maxPerBurst,
      strikes: 0
    }
  })
}

test.describe('a Visitor who spent the export budget', () => {
  test('is told when exports come back and offered to sign in', async ({
    page
  }, testInfo) => {
    await spendTheVisitorBurst(testInfo.testId)
    await page.goto(EXPORTABLE_MEME_PATHNAME)

    const formatTile = page
      .getByRole('dialog', { name: m.meme_download() })
      .getByRole('button', { name: m.meme_download_video() })

    await repeatUntilVisible(() => {
      return page
        .getByRole('button', { name: m.meme_download(), exact: true })
        .click()
    }, formatTile)

    await formatTile.click()

    await expect(
      page.getByText(SIGN_IN_REQUIRED_MESSAGE_START, { exact: false })
    ).toBeVisible()
    await expect(getAuthDialogSignInButton(page)).toBeVisible()
  })
})
