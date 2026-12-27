import { expect, type Page } from '@playwright/test'
import { prismaClient } from '~/db/client.server'
import type { User } from '~/db/generated/prisma/client'
import { m } from '~/paraglide/messages'
import { getStripeClient } from '~/server/platforms/stripe.server'
import { signInWithPassword } from './auth-flows'
import { E2E_PASSWORD, E2E_ROLES, STRIPE_OUTAGE_CUSTOMER_ID } from './constants'
import { E2E_STRIPE_PRICE_IDS, resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import {
  createStripeSubscription,
  getStripeCustomerId
} from './stripe-customer'

const ban = async (page: Page, { id, name }: Pick<User, 'id' | 'name'>) => {
  const dialog = page.getByRole('alertdialog', { name: `Bannir ${name}` })

  await page.goto(`/admin/users/${id}`)
  await repeatUntilVisible(async () => {
    await page.getByRole('button', { name: 'Bannir' }).click()
  }, dialog)
  await dialog.getByRole('button', { name: 'Bannir' }).click()
  await expect(dialog).toBeHidden()
}

const findBan = async (userId: string) => {
  const [user, auditCount] = await Promise.all([
    prismaClient.user.findUniqueOrThrow({
      where: { id: userId },
      select: { banned: true, _count: { select: { sessions: true } } }
    }),
    prismaClient.adminAuditLog.count({
      where: { action: 'ban', targetType: 'user', targetId: userId }
    })
  ])

  return {
    isBanned: user.banned,
    sessionCount: user._count.sessions,
    auditCount
  }
}

test.describe('the Creator', () => {
  test.use({ storageState: resolveStorageStatePath('creator') })

  test('bans a Premium: the subscription is set to end, and the account is locked out', async ({
    page
  }) => {
    const { id: subscriptionId } = await createStripeSubscription({
      customerId: await getStripeCustomerId(E2E_ROLES.banned.id),
      priceId: E2E_STRIPE_PRICE_IDS.monthly
    })

    await ban(page, E2E_ROLES.banned)
    await expect(page.getByText('Utilisateur banni')).toBeVisible()

    expect(
      await getStripeClient().subscriptions.retrieve(subscriptionId)
    ).toMatchObject({ status: 'active', cancel_at_period_end: true })
    expect(await findBan(E2E_ROLES.banned.id)).toStrictEqual({
      isBanned: true,
      sessionCount: 0,
      auditCount: 1
    })

    await page.context().clearCookies({ name: /^better-auth/u })
    await page.goto('/')

    const { loginPanel } = await signInWithPassword(page, {
      email: E2E_ROLES.banned.email,
      password: E2E_PASSWORD
    })

    await expect(loginPanel.getByText(m.auth_error_banned_user())).toBeVisible()
  })

  test('learns that Stripe failed to end the subscription of a User who is banned all the same', async ({
    page
  }) => {
    await prismaClient.user.update({
      where: { id: E2E_ROLES.bannedDuringOutage.id },
      data: { stripeCustomerId: STRIPE_OUTAGE_CUSTOMER_ID }
    })

    await ban(page, E2E_ROLES.bannedDuringOutage)

    await expect(
      page.getByText(
        "Utilisateur banni, mais l'arrêt de son abonnement a échoué : vérifiez-le dans Stripe"
      )
    ).toBeVisible()
    await expect(page.getByText('Banni', { exact: true })).toBeVisible()
    expect(await findBan(E2E_ROLES.bannedDuringOutage.id)).toStrictEqual({
      isBanned: true,
      sessionCount: 0,
      auditCount: 1
    })
  })
})
