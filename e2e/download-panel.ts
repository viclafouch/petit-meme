import type { Page } from '@playwright/test'
import { m } from '~/paraglide/messages'
import { expectMemeFileDownloaded } from './downloads'
import { repeatUntilVisible } from './hydration'

export const openDownloadPanel = async (page: Page) => {
  const panel = page.getByRole('dialog', { name: m.meme_download() })

  await repeatUntilVisible(() => {
    return page
      .getByRole('button', { name: m.meme_download(), exact: true })
      .click()
  }, panel)

  return panel
}

export const downloadVideo = async (page: Page) => {
  const panel = await openDownloadPanel(page)
  const downloadPromise = page.waitForEvent('download')

  await panel.getByRole('button', { name: m.meme_download_video() }).click()

  await expectMemeFileDownloaded({
    download: await downloadPromise,
    format: 'mp4'
  })
}
