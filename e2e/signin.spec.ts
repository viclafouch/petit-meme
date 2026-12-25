import { expect } from '@playwright/test'
import { m } from '~/paraglide/messages'
import { openAuthDialog, signInWithPassword } from './auth-flows'
import { E2E_PASSWORD, E2E_ROLES } from './constants'
import { E2E_BASE_URL } from './env'
import { test } from './fixtures'

type SocialProvider = {
  id: string
  label: string
  authorizeOrigin: string
}

const SOCIAL_PROVIDERS = [
  {
    id: 'twitter',
    label: m.auth_continue_with_x(),
    authorizeOrigin: 'https://x.com'
  },
  {
    id: 'discord',
    label: m.auth_continue_with_discord(),
    authorizeOrigin: 'https://discord.com'
  }
] as const satisfies readonly SocialProvider[]

test.describe('the sign in', () => {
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

  for (const provider of SOCIAL_PROVIDERS) {
    test(`the ${provider.id} button hands the Visitor over to ${provider.id}`, async ({
      page
    }) => {
      await page.route(`${provider.authorizeOrigin}/**`, (route) => {
        return route.abort()
      })

      await page.goto('/')

      const dialog = await openAuthDialog(page)
      const providerButton = dialog.getByRole('button', {
        name: provider.label
      })

      await expect(providerButton).toBeVisible()

      const [authorizeRequest] = await Promise.all([
        page.waitForRequest((request) => {
          return request.url().startsWith(provider.authorizeOrigin)
        }),
        providerButton.click()
      ])

      const redirectUri = new URL(authorizeRequest.url()).searchParams.get(
        'redirect_uri'
      )

      expect(redirectUri).toBe(
        `${E2E_BASE_URL}/api/auth/callback/${provider.id}`
      )
    })
  }
})
