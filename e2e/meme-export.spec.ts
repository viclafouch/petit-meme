import { expect, type Page } from '@playwright/test'
import type { MemeDerivedFormat } from '~/constants/bunny'
import { m } from '~/paraglide/messages'
import { E2E_NAMED_MEMES } from './content'
import { expectMemeFileDownloaded } from './downloads'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { buildNamedMemeActionPattern, getMemeList } from './library'

const EXPORTABLE_MEME = E2E_NAMED_MEMES.mostViewed
const EXPORTABLE_MEME_PATHNAME = `/memes/${EXPORTABLE_MEME.id}`

const FORMAT_LABELS = {
  mp4: m.meme_download_video,
  mp3: m.meme_export_sound_only
} as const satisfies Record<MemeDerivedFormat, () => string>

const pickDownloadFormat = async (page: Page, format: MemeDerivedFormat) => {
  const formatTile = page
    .getByRole('dialog', { name: m.meme_download() })
    .getByRole('button', { name: FORMAT_LABELS[format]() })

  await repeatUntilVisible(() => {
    return page
      .getByRole('button', { name: m.meme_download(), exact: true })
      .click()
  }, formatTile)

  await formatTile.click()
}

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

test.describe('a free User', () => {
  test.use({ storageState: resolveStorageStatePath('free') })

  test('picks the sound from the download submenu of a Meme card', async ({
    page
  }) => {
    await page.goto('/memes')

    const downloadSubmenu = page.getByRole('menuitem', {
      name: m.meme_download(),
      exact: true
    })

    await repeatUntilVisible(() => {
      return getFirstMemeCardOptionsButton(page).click()
    }, downloadSubmenu)

    await downloadSubmenu.press('ArrowRight')

    const audioItem = page.getByRole('menuitem', {
      name: m.meme_export_sound_only()
    })

    await expect(audioItem).toBeVisible()
    await audioItem.press('Enter')

    await expect(
      page.getByRole('dialog', { name: m.audio_upsell_title() })
    ).toBeVisible()
  })

  test('is offered Premium for the sound and says no with the video', async ({
    page
  }) => {
    await page.goto(EXPORTABLE_MEME_PATHNAME)

    await pickDownloadFormat(page, 'mp3')

    const upsellDialog = page.getByRole('dialog', {
      name: m.audio_upsell_title()
    })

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
})
