import type { Page } from '@playwright/test'
import { ONE_HOUR_IN_SECONDS } from '~/constants/time'
import type { User } from '~/db/generated/prisma/client'
import { m } from '~/paraglide/messages'
import { createEmailVerificationPath } from '~/server/auth/email-verification.server'
import { E2E_AUTH_SECRET } from './env'
import { repeatUntilVisible } from './hydration'
import { E2E_LOCALE } from './locales'

export const openAuthDialog = async (page: Page) => {
  const dialog = page.getByRole('dialog')

  await repeatUntilVisible(async () => {
    await page
      .getByRole('banner')
      .getByRole('button', { name: m.nav_sign_in() })
      .click()
  }, dialog)

  return dialog
}

type PasswordCredentials = {
  email: string
  password: string
}

export const signInWithPassword = async (
  page: Page,
  { email, password }: PasswordCredentials
) => {
  const dialog = await openAuthDialog(page)
  const loginPanel = dialog.getByRole('tabpanel')

  await loginPanel.getByRole('textbox', { name: m.common_email() }).fill(email)
  await loginPanel.getByLabel(m.common_password()).fill(password)
  await loginPanel.getByRole('button', { name: m.nav_sign_in() }).click()

  return { dialog, loginPanel }
}

export const getAuthDialogSignInButton = (page: Page) => {
  return page
    .getByRole('dialog')
    .getByRole('tabpanel')
    .getByRole('button', { name: m.nav_sign_in() })
}

export const buildEmailVerificationUrl = (user: Pick<User, 'id' | 'email'>) => {
  return createEmailVerificationPath({
    user,
    secret: E2E_AUTH_SECRET,
    expiresInSeconds: ONE_HOUR_IN_SECONDS,
    locale: E2E_LOCALE
  })
}
