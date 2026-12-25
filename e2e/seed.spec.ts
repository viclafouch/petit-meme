import { expect } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'

test.use({ storageState: resolveStorageStatePath('free') })

test.describe('the seed', () => {
  test('a signed in Visitor lands on the home page', async ({ page }) => {
    const response = await page.goto('/')

    expect(response?.status()).toBe(HTTP_STATUS.OK)
    await expect(page.getByRole('main')).toBeVisible()
  })
})
