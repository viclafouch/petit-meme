import { expect } from '@playwright/test'
import { HOUR } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import {
  EXPORT_RATE_KEYS,
  UNKNOWN_REQUESTER_ENTRY
} from '~/helpers/export-rate'
import { m } from '~/paraglide/messages'
import { E2E_NAMED_MEMES } from './content'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'

const EXPORTABLE_MEME_PATHNAME = `/memes/${E2E_NAMED_MEMES.mostViewed.id}`

test.describe('a Visitor who exported like a script', () => {
  test('is refused without a reason', async ({ page }, testInfo) => {
    await prismaClient.exportRate.create({
      data: {
        ...UNKNOWN_REQUESTER_ENTRY,
        key: EXPORT_RATE_KEYS.visitor(`e2e-${testInfo.testId}`),
        strikes: 1,
        blockedUntil: new Date(Date.now() + HOUR)
      }
    })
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

    await expect(page.getByText(m.error_export_refused())).toBeVisible()
  })
})
