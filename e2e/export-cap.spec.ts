import { expect, type Page } from '@playwright/test'
import { DAY } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import { ActivityEventType } from '~/db/generated/prisma/enums'
import { FREE_CAPS } from '~/helpers/cap'
import { m } from '~/paraglide/messages'
import { E2E_PASSWORD, E2E_ROLES } from './constants'
import { E2E_FILLER_MEMES, E2E_NAMED_MEMES } from './content'
import { downloadVideo, openDownloadPanel } from './download-panel'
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

const openMemeDownloadPanel = async (page: Page, memeId: string) => {
  await page.goto(`/memes/${memeId}`)

  return openDownloadPanel(page)
}

const downloadMemeVideo = async (page: Page, memeId: string) => {
  await page.goto(`/memes/${memeId}`)
  await downloadVideo(page)
}

const getInvitation = (page: Page) => {
  return page.getByRole('dialog', { name: m.export_upsell_title() })
}

const expectRefusedWithInvitation = async (page: Page, memeId: string) => {
  const panel = await openMemeDownloadPanel(page, memeId)

  await panel.getByRole('button', { name: m.meme_download_video() }).click()

  const invitation = getInvitation(page)

  await expect(invitation).toBeVisible()
  await invitation.getByRole('button', { name: m.common_not_now() }).click()
  await expect(invitation).toBeHidden()
}

test.describe('the daily limit', () => {
  test('lets a Visitor take one last Meme, then invites to Premium', async ({
    page
  }, testInfo) => {
    const exporter = { ipAddress: `e2e-${testInfo.testId}` }

    await recordExports({ exporter, count: FREE_CAPS.export, daysAgo: 1 })
    await recordExports({ exporter, count: FREE_CAPS.export - 1 })

    const panel = await openMemeDownloadPanel(page, FIRST_MEME.id)

    await expect(
      panel.getByText(m.meme_export_free_note({ cap: FREE_CAPS.export }))
    ).toBeVisible()

    await downloadMemeVideo(page, FIRST_MEME.id)
    await downloadMemeVideo(page, FIRST_MEME.id)
    await expectRefusedWithInvitation(page, SECOND_MEME.id)

    const takenMemes = await prismaClient.activityEvent.findMany({
      where: { ...exporter, memeId: FIRST_MEME.id },
      select: { metadata: true }
    })

    expect(takenMemes).toContainEqual({ metadata: { source: 'page' } })
  })

  test.describe('a free User one Meme away from the limit', () => {
    test('takes the last one, is refused the next, and stays refused after signing out and back in', async ({
      page,
      baseURL
    }) => {
      const role = E2E_ROLES.exportJourney

      await prismaClient.activityEvent.deleteMany({
        where: { userId: role.id }
      })
      await recordExports({
        exporter: { userId: role.id },
        count: FREE_CAPS.export - 1
      })

      const signIn = await page.request.post('/api/auth/sign-in/email', {
        headers: { origin: baseURL ?? '' },
        data: { email: role.email, password: E2E_PASSWORD }
      })

      expect(signIn.ok()).toBe(true)

      await downloadMemeVideo(page, FIRST_MEME.id)
      await expectRefusedWithInvitation(page, SECOND_MEME.id)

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

      await expectRefusedWithInvitation(page, SECOND_MEME.id)
    })
  })

  test.describe('a Premium', () => {
    test.use({ storageState: resolveStorageStatePath('premium') })

    test('never meets it', async ({ page }) => {
      await recordExports({
        exporter: { userId: E2E_ROLES.premium.id },
        count: FREE_CAPS.export
      })

      await downloadMemeVideo(page, FIRST_MEME.id)

      await expect(getInvitation(page)).toBeHidden()
    })
  })
})
