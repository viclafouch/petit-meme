import { expect, type Page } from '@playwright/test'
import { PREMIUM_REMINDER_STORAGE_KEY } from '~/constants/plan'
import { INSTALL_OFFER_STORAGE_KEY } from '~/constants/pwa'
import { m } from '~/paraglide/messages'
import { E2E_NAMED_MEMES } from './content'
import { expectMemeFileDownloaded } from './downloads'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { PHONE_VIEWPORT } from './viewports'

const MEME_PATHNAME = `/memes/${E2E_NAMED_MEMES.mostViewed.id}`

const forgetFollowUps = (page: Page, storageKeys: string[]) => {
  return page.addInitScript((keys) => {
    if (window === window.top) {
      for (const key of keys) {
        localStorage.removeItem(key)
      }
    }
  }, storageKeys)
}

const downloadVideo = async (page: Page) => {
  const videoTile = page
    .getByRole('dialog', { name: m.meme_download() })
    .getByRole('button', { name: m.meme_download_video() })

  await repeatUntilVisible(() => {
    return page
      .getByRole('button', { name: m.meme_download(), exact: true })
      .click()
  }, videoTile)

  const downloadPromise = page.waitForEvent('download')

  await videoTile.click()

  await expectMemeFileDownloaded({
    download: await downloadPromise,
    format: 'mp4'
  })
}

const getPremiumDialog = (page: Page) => {
  return page.getByRole('dialog', { name: m.premium_reminder_title() })
}

const getInstallOffer = (page: Page) => {
  return page.getByRole('dialog', { name: m.install_offer_title() })
}

test.describe('after an export', () => {
  test('keeps Premium quiet until a download, then takes no for an answer', async ({
    page
  }) => {
    await forgetFollowUps(page, [PREMIUM_REMINDER_STORAGE_KEY])
    await page.goto(MEME_PATHNAME)

    const premiumDialog = getPremiumDialog(page)

    await expect(premiumDialog).toBeHidden()

    await downloadVideo(page)

    await expect(premiumDialog).toBeVisible()

    await premiumDialog
      .getByRole('button', { name: m.common_not_now() })
      .click()

    await expect(premiumDialog).toBeHidden()

    await downloadVideo(page)

    await expect(premiumDialog).toBeHidden()
  })

  test('offers Premium first, and never the app on a computer', async ({
    page
  }) => {
    await forgetFollowUps(page, [
      PREMIUM_REMINDER_STORAGE_KEY,
      INSTALL_OFFER_STORAGE_KEY
    ])
    await page.goto(MEME_PATHNAME)

    await downloadVideo(page)

    const premiumDialog = getPremiumDialog(page)

    await expect(premiumDialog).toBeVisible()
    await expect(getInstallOffer(page)).toBeHidden()

    await premiumDialog
      .getByRole('button', { name: m.common_not_now() })
      .click()
    await downloadVideo(page)

    await expect(getInstallOffer(page)).toBeHidden()
  })

  test.describe('on a phone', () => {
    test.use({ viewport: PHONE_VIEWPORT, hasTouch: true, isMobile: true })

    test('offers the app once Premium has spoken, and leads to the install guide', async ({
      page
    }) => {
      await forgetFollowUps(page, [INSTALL_OFFER_STORAGE_KEY])
      await page.goto(MEME_PATHNAME)

      await downloadVideo(page)

      const installOffer = getInstallOffer(page)

      await expect(installOffer).toBeVisible()
      await expect(getPremiumDialog(page)).toBeHidden()

      await installOffer.getByRole('button', { name: m.install_cta() }).click()

      await expect(
        page.getByRole('dialog', { name: m.install_guide_title() })
      ).toBeVisible()
      await expect(installOffer).toBeHidden()
    })
  })
})
