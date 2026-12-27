import { expect, type Locator, type Page } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { PREMIUM_REMINDER_STORAGE_KEY } from '~/constants/plan'
import { INSTALL_OFFER_STORAGE_KEY } from '~/constants/pwa'
import { m } from '~/paraglide/messages'
import { E2E_NAMED_MEMES } from './content'
import { expectMemeFileDownloaded } from './downloads'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { matchIsServerFunctionRequest } from './server-functions'
import { PHONE_VIEWPORT } from './viewports'

const MEME_PATHNAME = `/memes/${E2E_NAMED_MEMES.mostViewed.id}`

const dropInstallApi = (page: Page) => {
  return page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'install')
  })
}

const PAGE_MODULE_PATTERN = /\/assets\/.+\.js$/u

const REMINDER_MODULE_PATTERN = /\/assets\/premium-reminder-dialog-.+\.js$/u

const forgetFollowUps = (page: Page, storageKeys: string[]) => {
  return page.addInitScript((keys) => {
    if (window === window.top) {
      for (const key of keys) {
        localStorage.removeItem(key)
      }
    }
  }, storageKeys)
}

const openDownloadPanel = async (page: Page) => {
  const videoTile = page
    .getByRole('dialog', { name: m.meme_download() })
    .getByRole('button', { name: m.meme_download_video() })

  await repeatUntilVisible(() => {
    return page
      .getByRole('button', { name: m.meme_download(), exact: true })
      .click()
  }, videoTile)

  return videoTile
}

const pickVideo = async (page: Page, videoTile: Locator) => {
  const downloadPromise = page.waitForEvent('download')

  await videoTile.click()

  await expectMemeFileDownloaded({
    download: await downloadPromise,
    format: 'mp4'
  })
}

const downloadVideo = async (page: Page) => {
  await pickVideo(page, await openDownloadPanel(page))
}

const getPremiumDialog = (page: Page) => {
  return page.getByRole('dialog', { name: m.premium_reminder_title() })
}

const declinePremium = (page: Page) => {
  return getPremiumDialog(page)
    .getByRole('button', { name: m.common_not_now() })
    .click()
}

const getInstallOffer = (page: Page) => {
  return page.getByRole('dialog', { name: m.install_offer_title() })
}

test.describe('after an export', () => {
  test('keeps Premium quiet until a download, then takes no for an answer', async ({
    page
  }) => {
    await page.goto(MEME_PATHNAME)
    await page.localStorage.removeItem(PREMIUM_REMINDER_STORAGE_KEY)

    const premiumDialog = getPremiumDialog(page)

    await expect(premiumDialog).toBeHidden()

    await downloadVideo(page)

    await expect(premiumDialog).toBeVisible()

    await declinePremium(page)

    await expect(premiumDialog).toBeHidden()

    await downloadVideo(page)

    await expect(premiumDialog).toBeHidden()
  })

  test('leaves the page alone when the reminder cannot load, and still counts the export', async ({
    page
  }) => {
    await forgetFollowUps(page, [PREMIUM_REMINDER_STORAGE_KEY])
    await page.goto(MEME_PATHNAME)

    const videoTile = await openDownloadPanel(page)
    const pageLoads: string[] = []

    page.on('domcontentloaded', () => {
      pageLoads.push(page.url())
    })
    await page.route(PAGE_MODULE_PATTERN, (route) => {
      return route.abort('internetdisconnected')
    })

    const failedReminder = page.waitForEvent('requestfailed', (request) => {
      return REMINDER_MODULE_PATTERN.test(request.url())
    })
    const exportRecord = page.waitForResponse((response) => {
      const request = response.request()

      return (
        matchIsServerFunctionRequest(request) &&
        (request.postData() ?? '').includes('deliveredMode')
      )
    })

    await pickVideo(page, videoTile)
    await failedReminder

    const recordResponse = await exportRecord

    expect(recordResponse.status()).toBe(HTTP_STATUS.OK)
    await expect(getPremiumDialog(page)).toBeHidden()

    await page.unroute(PAGE_MODULE_PATTERN)
    await downloadVideo(page)

    await expect(getPremiumDialog(page)).toBeVisible()
    expect(pageLoads).toStrictEqual([])
  })

  test('offers Premium first, and never the app on a computer', async ({
    page
  }) => {
    await page.goto(MEME_PATHNAME)
    await page.localStorage.removeItem(PREMIUM_REMINDER_STORAGE_KEY)
    await page.localStorage.removeItem(INSTALL_OFFER_STORAGE_KEY)

    await downloadVideo(page)

    await expect(getPremiumDialog(page)).toBeVisible()
    await expect(getInstallOffer(page)).toBeHidden()

    await declinePremium(page)
    await downloadVideo(page)

    await expect(getInstallOffer(page)).toBeHidden()
  })

  test.describe('on a phone', () => {
    test.use({ viewport: PHONE_VIEWPORT, hasTouch: true, isMobile: true })

    test('offers the app once Premium has spoken, and leads to the install guide', async ({
      page
    }) => {
      await dropInstallApi(page)
      await page.goto(MEME_PATHNAME)
      await page.localStorage.removeItem(INSTALL_OFFER_STORAGE_KEY)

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
