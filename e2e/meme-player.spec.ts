import { expect } from '@playwright/test'
import { m } from '~/paraglide/messages'
import { E2E_NAMED_MEMES } from './content'
import { test } from './fixtures'
import { getFirstMemeCardLink } from './library'
import { readVideoIsPaused } from './video'

const LIBRARY_PATHNAME = '/memes/category/all'
const PLAYABLE_MEME = E2E_NAMED_MEMES.mostViewed
const PLAYABLE_MEME_PATHNAME = `/memes/${PLAYABLE_MEME.id}`

test.describe('the player', () => {
  test('a Meme of the library opens on its own page', async ({ page }) => {
    await page.goto(LIBRARY_PATHNAME)

    const playLink = getFirstMemeCardLink(page)
    const memePathname = await playLink.getAttribute('href')

    await playLink.click()

    await expect(page).toHaveURL(memePathname ?? '')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('a similar Meme opens on its own page', async ({ page }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const firstRelatedMeme = page
      .getByRole('complementary', { name: m.meme_related() })
      .getByRole('link')
      // oxlint-disable-next-line playwright/no-nth-methods -- the rail order is Algolia's: the first similar Meme is the one a Visitor reaches first
      .first()

    await expect(firstRelatedMeme).toBeVisible()

    await firstRelatedMeme.click()

    await expect(page).toHaveURL(/\/memes\/[^/]+$/u)
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(
      PLAYABLE_MEME.title
    )
  })

  test('pauses and plays the Video from its controls', async ({ page }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const player = page.getByTestId('meme-video-player')
    const video = player.getByTestId('meme-video')
    const pauseButton = player.getByRole('button', {
      name: m.meme_pause_video(),
      exact: true
    })

    await expect(player).toHaveAttribute('data-started', '')
    await player.hover()
    await pauseButton.click()

    await expect
      .poll(() => {
        return readVideoIsPaused(video)
      })
      .toBe(true)

    await player.hover()
    await player
      .getByRole('button', { name: m.meme_play_video(), exact: true })
      .click()

    await expect
      .poll(() => {
        return readVideoIsPaused(video)
      })
      .toBe(false)
  })

  test('a click on the Video pauses and plays it', async ({ page }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const player = page.getByTestId('meme-video-player')
    const video = player.getByTestId('meme-video')

    await expect(player.getByTestId('meme-poster')).toHaveCSS('opacity', '0')
    await expect
      .poll(() => {
        return readVideoIsPaused(video)
      })
      .toBe(false)

    await video.click()

    await expect
      .poll(() => {
        return readVideoIsPaused(video)
      })
      .toBe(true)

    await video.click()

    await expect
      .poll(() => {
        return readVideoIsPaused(video)
      })
      .toBe(false)
  })

  test('a Video paused the instant it starts shows its frame and plays again on a click', async ({
    page
  }) => {
    await page.addInitScript(() => {
      document.addEventListener(
        'playing',
        (event) => {
          if (event.target instanceof HTMLVideoElement) {
            event.target.pause()
          }
        },
        { capture: true, once: true }
      )
    })
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const player = page.getByTestId('meme-video-player')
    const video = player.getByTestId('meme-video')

    await expect(player.getByTestId('meme-poster')).toHaveCSS('opacity', '0')

    await video.click()

    await expect
      .poll(() => {
        return readVideoIsPaused(video)
      })
      .toBe(false)
  })

  test('shows the controls of a paused Video only under the mouse, with nothing in the middle', async ({
    page
  }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const player = page.getByTestId('meme-video-player')
    const pauseButton = player.getByRole('button', {
      name: m.meme_pause_video(),
      exact: true
    })
    const playButton = player.getByRole('button', {
      name: m.meme_play_video(),
      exact: true
    })
    const readControlsOpacity = () => {
      return playButton.evaluate((button) => {
        const controls = button.closest('.meme-player-chrome')

        return controls ? getComputedStyle(controls).opacity : null
      })
    }

    await expect(player).toHaveAttribute('data-started', '')
    await player.hover()
    await pauseButton.click()

    await expect(playButton).toHaveCount(1)
    await expect.poll(readControlsOpacity).toBe('1')

    await page.mouse.move(0, 0)

    await expect.poll(readControlsOpacity).toBe('0')

    await player.hover()

    await expect.poll(readControlsOpacity).toBe('1')
  })

  test('plays the quality a Visitor picks for the rest of the session', async ({
    page
  }) => {
    await page.goto(PLAYABLE_MEME_PATHNAME)

    const player = page.getByTestId('meme-video-player')
    const qualityButton = player.getByRole('button', {
      name: m.meme_quality(),
      exact: true
    })
    const getQualityItem = (name: string | RegExp) => {
      return page.getByRole('menuitemradio', { name, exact: true })
    }

    await expect(player).toHaveAttribute('data-started', '')
    await player.hover()
    await qualityButton.click()

    await expect(
      getQualityItem(new RegExp(`^${m.meme_quality_auto()}`, 'u'))
    ).toBeChecked()
    await expect(getQualityItem('360p')).not.toBeChecked()

    const lowQualitySegment = page.waitForRequest(/\/240p\/video\d+\.ts/u)

    await getQualityItem('240p').click()
    await lowQualitySegment

    const lowQualitySegmentAfterReload =
      page.waitForRequest(/\/240p\/video\d+\.ts/u)

    await page.reload()
    await lowQualitySegmentAfterReload

    await expect(player).toHaveAttribute('data-started', '')
    await player.hover()
    await qualityButton.click()

    await expect(getQualityItem('240p')).toBeChecked()
  })
})
