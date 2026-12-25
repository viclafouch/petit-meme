import { expect } from '@playwright/test'
import { m } from '~/paraglide/messages'
import { test } from './fixtures'
import { getReelAt } from './library'

const REEL_ON_SCREEN_RATIO = 0.5
const FIRST_REEL_INDEX = 0
const NEXT_REEL_INDEX = 1

test.describe('the Reels', () => {
  test('the down arrow hands over to the next Meme', async ({ page }) => {
    await page.goto('/reels')

    const currentReel = getReelAt(page, FIRST_REEL_INDEX)
    const nextReel = getReelAt(page, NEXT_REEL_INDEX)

    await expect(currentReel).toBeInViewport({ ratio: REEL_ON_SCREEN_RATIO })
    await expect(nextReel).not.toBeInViewport({ ratio: REEL_ON_SCREEN_RATIO })

    await expect(
      page.getByRole('feed', { name: m.meme_video_feed() })
    ).toBeFocused()
    await page.keyboard.press('ArrowDown')

    await expect(nextReel).toBeInViewport({ ratio: REEL_ON_SCREEN_RATIO })
    await expect(currentReel).not.toBeInViewport({
      ratio: REEL_ON_SCREEN_RATIO
    })
  })
})
