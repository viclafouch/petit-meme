import { expect, type Page } from '@playwright/test'
import { m } from '~/paraglide/messages'
import { E2E_LANDSCAPE_MEME, E2E_NAMED_MEMES } from './content'
import { openDownloadPanel } from './download-panel'
import { expectMemeFileDownloaded } from './downloads'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { buildNamedMemeActionPattern, getMemeList } from './library'

const EXPORTABLE_MEME = E2E_NAMED_MEMES.mostViewed
const EXPORTABLE_MEME_PATHNAME = `/memes/${EXPORTABLE_MEME.id}`

const getFirstMemeCardOptionsButton = (page: Page) => {
  return (
    getMemeList(page)
      .getByRole('button', {
        name: buildNamedMemeActionPattern(m.meme_open_options_named)
      })
      // oxlint-disable-next-line playwright/no-nth-methods -- any Meme card will do: every card carries the same menu
      .first()
  )
}

const openDownloadSubmenu = async (page: Page) => {
  await page.goto('/memes')

  const downloadSubmenu = page.getByRole('menuitem', {
    name: m.meme_download(),
    exact: true
  })

  await repeatUntilVisible(() => {
    return getFirstMemeCardOptionsButton(page).click()
  }, downloadSubmenu)

  await downloadSubmenu.press('ArrowRight')
}

const LOCKED_MENU_ITEMS = [
  {
    name: 'the sound',
    label: m.meme_export_choice_as_mp3,
    invitation: m.audio_upsell_title
  },
  {
    name: 'the video without the logo',
    label: m.meme_export_choice_without_logo,
    invitation: m.watermark_upsell_title
  }
] as const

const LOCKED_CHOICES = [
  { name: 'the sound', detail: m.meme_export_choice_as_mp3 },
  {
    name: 'the video without the logo',
    detail: m.meme_export_choice_without_logo
  }
] as const

test.describe('a free User', () => {
  test.use({ storageState: resolveStorageStatePath('free') })

  for (const { name, label, invitation } of LOCKED_MENU_ITEMS) {
    test(`is offered Premium for ${name} from a Meme card, and says no with the free video`, async ({
      page
    }) => {
      await openDownloadSubmenu(page)

      const lockedItem = page.getByRole('menuitem', { name: label() })

      await expect(lockedItem).toBeVisible()
      await lockedItem.press('Enter')

      const upsellDialog = page.getByRole('dialog', { name: invitation() })
      const downloadPromise = page.waitForEvent('download')

      await upsellDialog
        .getByRole('button', { name: m.meme_download_video() })
        .click()

      await expectMemeFileDownloaded({
        download: await downloadPromise,
        format: 'mp4'
      })
      await expect(upsellDialog).toBeHidden()
    })
  }

  for (const { name, detail } of LOCKED_CHOICES) {
    test(`reaches the pricing page from ${name} in the download panel`, async ({
      page
    }) => {
      await page.goto(EXPORTABLE_MEME_PATHNAME)

      const panel = await openDownloadPanel(page)

      await panel.getByRole('radio', { name: detail() }).click()
      await panel.getByRole('link', { name: m.nav_upgrade_premium() }).click()

      await expect(page).toHaveURL('/pricing')
      await expect(panel).toBeHidden()
    })
  }
})

test.describe('a Visitor on a tablet in landscape', () => {
  test.use({ viewport: { width: 1180, height: 750 }, hasTouch: true })

  test('sees the whole download action without scrolling', async ({ page }) => {
    await page.goto(EXPORTABLE_MEME_PATHNAME)

    const panel = await openDownloadPanel(page)

    await expect(
      panel.getByRole('button', { name: m.meme_download_video() })
    ).toBeInViewport({ ratio: 1 })
  })
})

const openLandscapeMemePanel = async (page: Page) => {
  await page.goto(`/memes/${E2E_LANDSCAPE_MEME.id}`)

  const panel = await openDownloadPanel(page)

  return panel.getByTestId('animated-preview')
}

test.describe('the animated preview of a landscape Meme on a computer', () => {
  test('never plays for a person who reduced motion', async ({ page }) => {
    const preview = await openLandscapeMemePanel(page)

    await expect(preview).toHaveCount(1)
    await expect(preview).toBeHidden()
  })

  test.describe('without that setting', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('plays in the download panel', async ({ page }) => {
      await expect(await openLandscapeMemePanel(page)).toBeVisible()
    })
  })
})
