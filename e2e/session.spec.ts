import { z } from 'zod'
import { expect, type Page } from '@playwright/test'
import { AUTH_BASE_PATH } from '~/constants/auth'
import { HTTP_STATUS } from '~/constants/http'
import { DAY, DAYS_PER_WEEK, HOUR } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import { E2E_ROLES } from './constants'
import { E2E_BASE_URL, resolveStorageStatePath } from './env'
import { test } from './fixtures'

const SESSION_SCHEMA = z.object({ user: z.object({ id: z.string() }) })

const SESSION_LIFETIME_MS = DAYS_PER_WEEK * DAY
const SESSION_AGE_MS = 2 * HOUR
const COOKIE_CACHE_NAME = 'better-auth.session_data'

test.use({ storageState: resolveStorageStatePath('session') })

const readSessionUserId = async (page: Page) => {
  const response = await page.request.get(`${AUTH_BASE_PATH}/get-session`)

  expect(response.status()).toBe(HTTP_STATUS.OK)

  const { user } = SESSION_SCHEMA.parse(await response.json())

  return user.id
}

const findSessionEnd = async () => {
  const { expiresAt } = await prismaClient.session.findFirstOrThrow({
    where: { userId: E2E_ROLES.session.id }
  })

  return expiresAt.getTime()
}

test.describe('the session', () => {
  test('is read from its cookie, then renewed in the database once the cookie is stale', async ({
    page
  }) => {
    const agedSessionEnd = Date.now() + SESSION_LIFETIME_MS - SESSION_AGE_MS

    await prismaClient.session.updateMany({
      where: { userId: E2E_ROLES.session.id },
      data: { expiresAt: new Date(agedSessionEnd) }
    })

    expect(await readSessionUserId(page)).toBe(E2E_ROLES.session.id)
    expect(await findSessionEnd()).toBe(agedSessionEnd)

    await page.context().clearCookies({ name: COOKIE_CACHE_NAME })

    expect(await readSessionUserId(page)).toBe(E2E_ROLES.session.id)
    expect(await findSessionEnd()).toBeGreaterThan(agedSessionEnd)

    const cookies = await page.context().cookies()

    expect(
      cookies.map(({ name }) => {
        return name
      })
    ).toContain(COOKIE_CACHE_NAME)
  })

  test('opens no way to link a social account', async ({ page }) => {
    const response = await page.request.post(`${AUTH_BASE_PATH}/link-social`, {
      headers: { origin: E2E_BASE_URL },
      data: { provider: 'discord' }
    })

    expect(response.status()).toBe(HTTP_STATUS.NOT_FOUND)
  })
})
