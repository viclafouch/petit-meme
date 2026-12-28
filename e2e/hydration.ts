import { expect, type Locator, type Page, type Request } from '@playwright/test'

const HYDRATED_ACTION_MS = 5000
const HYDRATION_GIVE_UP_MS = 20_000

export const repeatUntilVisible = async (
  act: () => Promise<void>,
  target: Locator
) => {
  await expect(async () => {
    await act()
    await expect(target).toBeVisible({ timeout: HYDRATED_ACTION_MS })
  }).toPass({ timeout: HYDRATION_GIVE_UP_MS })
}

export const expectVisibleAfterReload = async (page: Page, target: Locator) => {
  await expect(async () => {
    await page.reload()
    await expect(target).toBeVisible({ timeout: HYDRATED_ACTION_MS })
  }).toPass({ timeout: HYDRATION_GIVE_UP_MS })
}

type RepeatUntilNavigatedParams = {
  page: Page
  from: string
}

export const repeatUntilNavigated = async (
  act: () => Promise<void>,
  { page, from }: RepeatUntilNavigatedParams
) => {
  await expect(async () => {
    await act()
    await expect(page).not.toHaveURL(from, { timeout: HYDRATED_ACTION_MS })
  }).toPass({ timeout: HYDRATION_GIVE_UP_MS })
}

type RepeatUntilRequestedParams = {
  page: Page
  request: RegExp | ((request: Request) => boolean)
}

export const repeatUntilRequested = async (
  act: () => Promise<void>,
  { page, request }: RepeatUntilRequestedParams
) => {
  await expect(async () => {
    await Promise.all([
      page.waitForRequest(request, { timeout: HYDRATED_ACTION_MS }),
      act()
    ])
  }).toPass({ timeout: HYDRATION_GIVE_UP_MS })
}

export const repeatUntilHidden = async (
  act: () => Promise<void>,
  target: Locator
) => {
  await expect(async () => {
    await act()
    await expect(target).toBeHidden({ timeout: HYDRATED_ACTION_MS })
  }).toPass({ timeout: HYDRATION_GIVE_UP_MS })
}
