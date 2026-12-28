import { expect, type Page } from '@playwright/test'
import { INSTALL_OFFER_STORAGE_KEY } from '~/constants/pwa'
import { m } from '~/paraglide/messages'
import { E2E_NAMED_MEMES } from './content'
import { downloadVideo } from './download-panel'
import { test } from './fixtures'
import { PHONE_VIEWPORT } from './viewports'

const MEME_PATHNAME = `/memes/${E2E_NAMED_MEMES.mostViewed.id}`

const dropInstallApi = (page: Page) => {
  return page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'install')
  })
}

const getInstallOffer = (page: Page) => {
  return page.getByRole('dialog', { name: m.install_offer_title() })
}

test.describe('after an export', () => {
  test('never offers the app on a computer', async ({ page }) => {
    await page.goto(MEME_PATHNAME)
    await page.localStorage.removeItem(INSTALL_OFFER_STORAGE_KEY)

    await downloadVideo(page)

    await expect(getInstallOffer(page)).toBeHidden()
  })

  test.describe('on a phone', () => {
    test.use({ viewport: PHONE_VIEWPORT, hasTouch: true, isMobile: true })

    test('offers the app, and leads to the install guide', async ({ page }) => {
      await dropInstallApi(page)
      await page.goto(MEME_PATHNAME)
      await page.localStorage.removeItem(INSTALL_OFFER_STORAGE_KEY)

      await downloadVideo(page)

      const installOffer = getInstallOffer(page)

      await expect(installOffer).toBeVisible()

      await installOffer.getByRole('button', { name: m.install_cta() }).click()

      await expect(
        page.getByRole('dialog', { name: m.install_guide_title() })
      ).toBeVisible()
      await expect(installOffer).toBeHidden()
    })
  })
})
