import { expect, type Page } from '@playwright/test'
import { DAY } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import { ActivityEventType } from '~/db/generated/prisma/enums'
import { FREE_CAPS } from '~/helpers/cap'
import { m } from '~/paraglide/messages'
import { E2E_ROLES } from './constants'
import { E2E_FILLER_MEMES, E2E_NAMED_MEMES } from './content'
import { expectMemeFileDownloaded } from './downloads'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'

const FIRST_MEME = E2E_NAMED_MEMES.mostViewed
const SECOND_MEME = E2E_NAMED_MEMES.english

type Exporter = { userId: string } | { ipAddress: string }

type RecordExportsParams = {
  exporter: Exporter
  count: number
  daysAgo?: number
}

const recordExports = async ({
  exporter,
  count,
  daysAgo = 0
}: RecordExportsParams) => {
  await prismaClient.activityEvent.createMany({
    data: E2E_FILLER_MEMES.slice(0, count).map((meme) => {
      return {
        ...exporter,
        type: ActivityEventType.DOWNLOAD,
        memeId: meme.id,
        createdAt: new Date(Date.now() - daysAgo * DAY)
      }
    })
  })
}

const openDownloadPanel = async (page: Page, memeId: string) => {
  await page.goto(`/memes/${memeId}`)

  const panel = page.getByRole('dialog', { name: m.meme_download() })

  await repeatUntilVisible(() => {
    return page
      .getByRole('button', { name: m.meme_download(), exact: true })
      .click()
  }, panel)

  return panel
}

const downloadVideo = async (page: Page, memeId: string) => {
  const panel = await openDownloadPanel(page, memeId)
  const downloadPromise = page.waitForEvent('download')

  await panel.getByRole('button', { name: m.meme_download_video() }).click()

  await expectMemeFileDownloaded({
    download: await downloadPromise,
    format: 'mp4'
  })
}

const getInvitation = (page: Page) => {
  return page.getByRole('dialog', {
    name: m.export_upsell_title({ cap: FREE_CAPS.export })
  })
}

test.describe('the daily limit', () => {
  test('lets a Visitor take one last Meme, then invites to Premium', async ({
    page
  }, testInfo) => {
    const exporter = { ipAddress: `e2e-${testInfo.testId}` }

    await recordExports({ exporter, count: FREE_CAPS.export, daysAgo: 1 })
    await recordExports({ exporter, count: FREE_CAPS.export - 1 })

    const panel = await openDownloadPanel(page, FIRST_MEME.id)

    await expect(
      panel.getByText(m.export_cap_remaining({ remaining: 1 }))
    ).toBeVisible()
    await page.keyboard.press('Escape')

    await downloadVideo(page, FIRST_MEME.id)
    await downloadVideo(page, FIRST_MEME.id)

    const secondPanel = await openDownloadPanel(page, SECOND_MEME.id)

    await expect(
      secondPanel.getByText(m.export_cap_reached({ cap: FREE_CAPS.export }))
    ).toBeVisible()

    await secondPanel
      .getByRole('button', { name: m.meme_download_video() })
      .click()

    await expect(getInvitation(page)).toBeVisible()
  })

  test.describe('a free User', () => {
    test.use({ storageState: resolveStorageStatePath('exportCapped') })

    test('is invited to Premium on a sixth Meme', async ({ page }) => {
      await recordExports({
        exporter: { userId: E2E_ROLES.exportCapped.id },
        count: FREE_CAPS.export
      })

      const panel = await openDownloadPanel(page, SECOND_MEME.id)

      await panel.getByRole('button', { name: m.meme_download_video() }).click()

      const invitation = getInvitation(page)

      await expect(invitation).toBeVisible()

      await invitation
        .getByRole('button', { name: m.export_upsell_wait() })
        .click()

      await expect(invitation).toBeHidden()
    })
  })

  test.describe('a Premium', () => {
    test.use({ storageState: resolveStorageStatePath('premium') })

    test('never meets it', async ({ page }) => {
      await recordExports({
        exporter: { userId: E2E_ROLES.premium.id },
        count: FREE_CAPS.export
      })

      await downloadVideo(page, FIRST_MEME.id)

      await expect(getInvitation(page)).toBeHidden()
    })
  })
})
