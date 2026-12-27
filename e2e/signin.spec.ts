import { expect, type Page } from '@playwright/test'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { m } from '~/paraglide/messages'
import { openAuthDialog, signInWithPassword } from './auth-flows'
import { E2E_PASSWORD, E2E_ROLES } from './constants'
import { DISCORD_ACCOUNTS, X_ACCOUNT } from './emulators/social'
import { E2E_BASE_URL } from './env'
import { test } from './fixtures'

type SocialProvider = {
  label: string
  authorizeOrigin: string
  avatarOrigin: string
}

const TWITTER = {
  label: m.auth_continue_with_x(),
  authorizeOrigin: 'https://x.com',
  avatarOrigin: 'https://pbs.twimg.com'
} as const satisfies SocialProvider

const DISCORD = {
  label: m.auth_continue_with_discord(),
  authorizeOrigin: 'https://discord.com',
  avatarOrigin: 'https://cdn.discordapp.com'
} as const satisfies SocialProvider

const AVATAR_PATH = 'public/apple-touch-icon.png'

type AuthorizeParams = {
  provider: SocialProvider
  accountId: string
}

const signInWithProvider = async (
  page: Page,
  { provider, accountId }: AuthorizeParams
) => {
  await page.route(`${provider.avatarOrigin}/**`, (route) => {
    return route.fulfill({ path: AVATAR_PATH })
  })
  await page.route(`${provider.authorizeOrigin}/**`, (route) => {
    return route.abort()
  })

  await page.goto('/')

  const dialog = await openAuthDialog(page)
  const [authorizeRequest] = await Promise.all([
    page.waitForRequest((request) => {
      return request.url().startsWith(provider.authorizeOrigin)
    }),
    dialog.getByRole('button', { name: provider.label }).click()
  ])
  const { searchParams } = new URL(authorizeRequest.url())
  const redirectUri = searchParams.get('redirect_uri') ?? ''
  const answer = new URLSearchParams({
    code: accountId,
    state: searchParams.get('state') ?? ''
  })

  await page.goto(`${redirectUri}?${answer}`)

  return { redirectUri }
}

const findUsersByEmail = (email: string) => {
  return db.orm.public.User.where({ email })
    .select('name', 'emailVerified', 'providerAvatar')
    .include('accounts', (accounts) => {
      return accounts.select('providerId', 'accountId')
    })
    .all()
}

test.describe('the sign in', () => {
  test('a User signs in with their password', async ({ page }) => {
    await page.goto('/')

    await signInWithPassword(page, {
      email: E2E_ROLES.free.email,
      password: E2E_PASSWORD
    })

    await expect(
      page.getByRole('banner').getByText(E2E_ROLES.free.name)
    ).toBeVisible()
  })

  test('an unverified account is told a new verification link is on its way', async ({
    page
  }) => {
    await page.goto('/')

    const { dialog, loginPanel } = await signInWithPassword(page, {
      email: E2E_ROLES.unverified.email,
      password: E2E_PASSWORD
    })

    await expect(
      loginPanel.getByText(m.auth_email_not_verified_title())
    ).toBeVisible()
    await expect(
      loginPanel.getByText(m.auth_email_not_verified_description())
    ).toBeVisible()
    await expect(dialog).toBeVisible()
  })

  test('a Visitor arrives with X, and keeps the name and the avatar they have there', async ({
    page
  }) => {
    const { redirectUri } = await signInWithProvider(page, {
      provider: TWITTER,
      accountId: X_ACCOUNT.id
    })

    expect(redirectUri).toBe(`${E2E_BASE_URL}/api/auth/callback/twitter`)
    await expect(
      page.getByRole('banner').getByText(X_ACCOUNT.name)
    ).toBeVisible()
    expect(await findUsersByEmail(X_ACCOUNT.confirmed_email)).toStrictEqual([
      {
        name: X_ACCOUNT.name,
        emailVerified: true,
        providerAvatar: X_ACCOUNT.profile_image_url,
        accounts: [{ providerId: 'twitter', accountId: X_ACCOUNT.id }]
      }
    ])
  })

  test('a Visitor arrives with Discord, then comes back to the same account', async ({
    page
  }) => {
    const account = DISCORD_ACCOUNTS.verified
    const { redirectUri } = await signInWithProvider(page, {
      provider: DISCORD,
      accountId: account.id
    })

    expect(redirectUri).toBe(`${E2E_BASE_URL}/api/auth/callback/discord`)

    await page.context().clearCookies({ name: /^better-auth/u })
    await signInWithProvider(page, {
      provider: DISCORD,
      accountId: account.id
    })

    await expect(
      page.getByRole('banner').getByText(account.global_name)
    ).toBeVisible()
    expect(await findUsersByEmail(account.email)).toMatchObject([
      {
        name: account.global_name,
        emailVerified: true,
        accounts: [{ providerId: 'discord', accountId: account.id }]
      }
    ])
  })

  test('a Discord account with an unverified address gets no account here', async ({
    page
  }) => {
    const account = DISCORD_ACCOUNTS.unverified

    await signInWithProvider(page, {
      provider: DISCORD,
      accountId: account.id
    })

    await expect(page).toHaveURL(/error=email_not_verified/u)
    expect(await findUsersByEmail(account.email)).toStrictEqual([])
  })
})

test.describe('the sign in, once the service worker runs', () => {
  test.use({ serviceWorkers: 'allow' })

  test('a Visitor comes back from Discord signed in once, with no error', async ({
    page
  }) => {
    const account = DISCORD_ACCOUNTS.verified
    const { id: userId } = await db.orm.public.User.where({
      email: account.email
    })
      .select('id')
      .firstOrThrow()
    const accountSessions = db.orm.public.Session.where({ userId })

    await accountSessions.deleteAndCount()
    await page.goto('/')
    await page.waitForFunction(() => {
      return navigator.serviceWorker.controller?.state === 'activated'
    })
    await signInWithProvider(page, {
      provider: DISCORD,
      accountId: account.id
    })

    await expect(
      page.getByRole('banner').getByText(account.global_name)
    ).toBeVisible()
    await expect(page).toHaveURL('/')
    expect(await countRows(accountSessions)).toBe(1)
  })
})
