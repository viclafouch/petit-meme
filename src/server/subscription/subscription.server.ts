import type { User } from 'better-auth'
import { createServerOnlyFn } from '@tanstack/react-start'
import { db } from '~/db/client.server'
import { prepareOnFirstRun } from '~/db/prepared-query.server'
import type { FilterFields, Subscription } from '~/db/types'
import {
  matchIsPremiumGranted,
  matchIsUserAdmin,
  type SessionUser
} from '~/helpers/role'
import {
  NEVER_PAID_STATUSES,
  PREMIUM_SUBSCRIPTION_STATUSES
} from '~/helpers/subscription'

export const premiumSubscriptionFilter = (
  subscription: FilterFields<'Subscription'>
) => {
  return subscription.status.in(PREMIUM_SUBSCRIPTION_STATUSES)
}

export const SUBSCRIPTION_STATE_FIELDS = [
  'status',
  'billingInterval',
  'periodEnd',
  'cancelAt',
  'cancelAtPeriodEnd',
  'endedAt'
] as const satisfies (keyof Subscription)[]

const preparePremiumSubscription = prepareOnFirstRun(() => {
  return db.prepare({ userId: 'pg/text@1' }, ({ userId }) => {
    return db.orm.public.Subscription.where((subscription) => {
      return subscription.referenceId.eq(userId)
    })
      .where(premiumSubscriptionFilter)
      .select(...SUBSCRIPTION_STATE_FIELDS)
      .orderBy((subscription) => {
        return subscription.periodEnd.desc()
      })
      .prepared.first()
  })
})

export const findPremiumSubscription = createServerOnlyFn(
  async (userId: User['id']) => {
    const premiumSubscription = await preparePremiumSubscription()

    return premiumSubscription.query(db.runtime(), { userId })
  }
)

export const matchIsUserPremium = createServerOnlyFn(
  async (user: SessionUser) => {
    if (matchIsUserAdmin(user) || matchIsPremiumGranted(user)) {
      return true
    }

    return Boolean(await findPremiumSubscription(user.id))
  }
)

const matchHasEverPaid = async (userId: User['id']) => {
  const paidSubscription = await db.orm.public.Subscription.where({
    referenceId: userId
  })
    .where((subscription) => {
      return subscription.status.notIn(NEVER_PAID_STATUSES)
    })
    .select('id')
    .first()

  return paidSubscription !== null
}

export type WelcomeOfferCandidate = {
  id: string
  role?: string | null
  premiumGrantedAt?: Date | null
}

export const matchCanTakeWelcomeOffer = createServerOnlyFn(
  async (user: WelcomeOfferCandidate): Promise<boolean> => {
    if (matchIsUserAdmin(user) || matchIsPremiumGranted(user)) {
      return false
    }

    return !(await matchHasEverPaid(user.id))
  }
)
