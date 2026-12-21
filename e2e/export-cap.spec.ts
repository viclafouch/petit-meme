import { expect, type Page } from '@playwright/test'
import { DAY } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import { ActivityEventType } from '~/db/generated/prisma/enums'
import { FREE_CAPS } from '~/helpers/cap'
import { m } from '~/paraglide/messages'
import { E2E_PASSWORD, E2E_ROLES } from './constants'
import { E2E_FILLER_MEMES, E2E_NAMED_MEMES } from './content'
import { expectMemeFileDownloaded } from './downloads'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { copyWatermarkedVideoTo } from './meme-files'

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

const expectRemaining = async (
  page: Page,
  memeId: string,
  remaining: number
) => {
  const panel = await openDownloadPanel(page, memeId)

  await expect(
    panel.getByText(m.export_cap_remaining({ remaining }))
  ).toBeVisible()
  await page.keyboard.press('Escape')
}

const expectRefusedWithInvitation = async (page: Page, memeId: string) => {
  const panel = await openDownloadPanel(page, memeId)

  await expect(
    panel.getByText(m.export_cap_reached({ cap: FREE_CAPS.export }))
  ).toBeVisible()
  await panel.getByRole('button', { name: m.meme_download_video() }).click()

  const invitation = getInvitation(page)

  await expect(invitation).toBeVisible()
  await invitation.getByRole('button', { name: m.export_upsell_wait() }).click()
  await expect(invitation).toBeHidden()
}

test.describe('the daily limit', () => {
  test('lets a Visitor take one last Meme, then invites to Premium', async ({
    page
  }, testInfo) => {
    const exporter = { ipAddress: `e2e-${testInfo.testId}` }

    await recordExports({ exporter, count: FREE_CAPS.export, daysAgo: 1 })
    await recordExports({ exporter, count: FREE_CAPS.export - 1 })

    await expectRemaining(page, FIRST_MEME.id, 1)
    await downloadVideo(page, FIRST_MEME.id)
    await downloadVideo(page, FIRST_MEME.id)
    await expectRefusedWithInvitation(page, SECOND_MEME.id)
  })

  test.describe('a free User', () => {
    test.use({ storageState: resolveStorageStatePath('exportCapped') })

    test('is invited to Premium on a sixth Meme', async ({ page }) => {
      await recordExports({
        exporter: { userId: E2E_ROLES.exportCapped.id },
        count: FREE_CAPS.export
      })

      await expectRefusedWithInvitation(page, SECOND_MEME.id)
    })
  })

  test.describe('a free User taking Meme after Meme', () => {
    test('takes five, is refused the sixth, and stays refused after signing out and back in', async ({
      page,
      baseURL
    }) => {
      const role = E2E_ROLES.exportJourney

      await prismaClient.activityEvent.deleteMany({
        where: { userId: role.id }
      })

      const signIn = await page.request.post('/api/auth/sign-in/email', {
        headers: { origin: baseURL ?? '' },
        data: { email: role.email, password: E2E_PASSWORD }
      })

      expect(signIn.ok()).toBe(true)
      const takenMemes = E2E_FILLER_MEMES.slice(0, FREE_CAPS.export)
      const sixthMeme = E2E_NAMED_MEMES.universal

      await copyWatermarkedVideoTo(
        [...takenMemes, sixthMeme].map((meme) => {
          return meme.bunnyId
        })
      )

      await takenMemes.reduce(async (previous, meme, taken) => {
        await previous
        await expectRemaining(page, meme.id, FREE_CAPS.export - taken)
        await downloadVideo(page, meme.id)
      }, Promise.resolve())

      await expectRefusedWithInvitation(page, sixthMeme.id)

      const header = page.getByRole('banner')

      await header.getByRole('button', { name: role.name }).click()
      await page.getByRole('menuitem', { name: m.nav_sign_out() }).click()

      const signInDialog = page.getByRole('dialog')

      await repeatUntilVisible(() => {
        return header
          .getByRole('button', { name: m.nav_sign_in(), exact: true })
          .click()
      }, signInDialog)

      const loginPanel = signInDialog.getByRole('tabpanel')

      await loginPanel
        .getByRole('textbox', { name: m.common_email() })
        .fill(role.email)
      await loginPanel.getByLabel(m.common_password()).fill(E2E_PASSWORD)
      await loginPanel.getByRole('button', { name: m.nav_sign_in() }).click()
      await expect(
        header.getByRole('button', { name: role.name })
      ).toBeVisible()

      await expectRefusedWithInvitation(page, sixthMeme.id)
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
