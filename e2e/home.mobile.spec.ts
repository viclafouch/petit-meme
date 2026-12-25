import { expect, type Request } from '@playwright/test'
import { m } from '~/paraglide/messages'
import { test } from './fixtures'

const matchIsAnimatedPreview = (request: Request) => {
  return request.url().endsWith('/preview.webp')
}

test.describe('the Studio demo of the home, with motion on', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('downloads its animated preview only when the scroll reaches it', async ({
    page
  }) => {
    const previewRequests: string[] = []

    page.on('request', (request) => {
      if (matchIsAnimatedPreview(request)) {
        previewRequests.push(request.url())
      }
    })

    await page.goto('/')

    expect(previewRequests).toHaveLength(0)

    const previewRequest = page.waitForRequest(matchIsAnimatedPreview)
    await page
      .getByRole('figure', { name: m.home_studio_demo_label() })
      .scrollIntoViewIfNeeded()

    await previewRequest
  })
})
