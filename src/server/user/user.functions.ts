import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {
  AVATAR_CATALOG,
  AVATAR_PROVIDER_SELECTION,
  type AvatarSelection
} from '~/constants/avatar'
import { HTTP_STATUS } from '~/constants/http'
import { LOCALE_SCHEMA } from '~/constants/locale'
import { RATE_LIMIT_UPDATE_AVATAR } from '~/constants/rate-limit'
import { db } from '~/db/client.server'
import { requireRelated } from '~/db/require-related.server'
import { matchIsAvatarPath, resolveAvatar } from '~/helpers/avatar'
import { localizeMeme } from '~/helpers/i18n-content'
import { authLogger } from '~/lib/logger'
import { getLocale } from '~/paraglide/runtime'
import { userRequiredMiddleware } from '~/server/auth/auth.middleware'
import { findCachedSession } from '~/server/auth/auth.server'
import { throwWithStatus } from '~/server/http/http.server'
import { withLocalizedTexts } from '~/server/meme/meme-rows.server'
import { createRateLimitMiddleware } from '~/server/rate-limit/rate-limit.middleware'
import { syncUserLocale } from '~/server/user/user.server'

export const updateUserLocale = createServerFn({ method: 'POST' })
  .validator((data) => {
    return LOCALE_SCHEMA.parse(data)
  })
  .handler(async ({ data }) => {
    const session = await findCachedSession(getRequest().headers)

    if (!session) {
      return
    }

    await syncUserLocale({ userId: session.user.id, locale: data.locale })
  })

const AVATAR_SELECTION_SCHEMA = z.enum([
  ...AVATAR_CATALOG.map((slot) => {
    return slot.id
  }),
  AVATAR_PROVIDER_SELECTION
])

const PROVIDER_AVATAR_UNAVAILABLE_MESSAGE = 'Provider avatar unavailable'

type ResolveNextAvatarParams = {
  selection: AvatarSelection
  providerAvatar: string | null
}

const resolveNextAvatar = ({
  selection,
  providerAvatar
}: ResolveNextAvatarParams) => {
  const nextImage = resolveAvatar({ selection, providerAvatar })

  if (nextImage === null) {
    return throwWithStatus(
      HTTP_STATUS.BAD_REQUEST,
      new Error(PROVIDER_AVATAR_UNAVAILABLE_MESSAGE)
    )
  }

  return nextImage
}

export const updateUserAvatar = createServerFn({ method: 'POST' })
  .validator((data) => {
    return AVATAR_SELECTION_SCHEMA.parse(data)
  })
  .middleware([
    userRequiredMiddleware,
    createRateLimitMiddleware(RATE_LIMIT_UPDATE_AVATAR)
  ])
  .handler(async ({ data: selection, context }) => {
    const { image, providerAvatar } = await db.orm.public.User.whereUnique({
      id: context.user.id
    })
      .select('image', 'providerAvatar')
      .firstOrThrow()

    const recoveredProviderAvatar =
      providerAvatar === null && image !== null && !matchIsAvatarPath(image)
        ? image
        : null

    const nextImage = resolveNextAvatar({
      selection,
      providerAvatar: providerAvatar ?? recoveredProviderAvatar
    })

    await db.orm.public.User.where({ id: context.user.id }).updateAndCount({
      image: nextImage,
      ...(!recoveredProviderAvatar
        ? {}
        : { providerAvatar: recoveredProviderAvatar })
    })

    authLogger.debug(
      { userId: context.user.id, selection },
      'User avatar updated'
    )

    return { image: nextImage }
  })

export const exportUserData = createServerFn({ method: 'GET' })
  .middleware([userRequiredMiddleware])
  .handler(async ({ context }) => {
    const userId = context.user.id
    const { stripeCustomerId, accounts, sessions, bookmarks, ...profile } =
      await db.orm.public.User.whereUnique({ id: userId })
        .select(
          'id',
          'name',
          'email',
          'emailVerified',
          'image',
          'providerAvatar',
          'createdAt',
          'updatedAt',
          'role',
          'locale',
          'lastActiveAt',
          'generationCount',
          'stripeCustomerId',
          'premiumGrantedAt',
          'termsAcceptedAt',
          'privacyAcceptedAt',
          'banned',
          'banReason',
          'banExpires'
        )
        .include('accounts', (account) => {
          return account.select('providerId', 'accountId', 'createdAt')
        })
        .include('sessions', (session) => {
          return session.select(
            'createdAt',
            'expiresAt',
            'ipAddress',
            'userAgent'
          )
        })
        .include('bookmarks', (bookmark) => {
          return bookmark.select('createdAt').include('meme', (meme) => {
            return meme.with(withLocalizedTexts)
          })
        })
        .firstOrThrow()

    const [subscriptions, studioGenerations, aiSearchLogs, activityEvents] =
      await Promise.all([
        db.orm.public.Subscription.where({ referenceId: userId })
          .select(
            'plan',
            'billingInterval',
            'status',
            'periodStart',
            'periodEnd'
          )
          .all(),
        db.orm.public.StudioGeneration.where({ userId })
          .select('createdAt', 'memeId')
          .orderBy((generation) => {
            return generation.createdAt.desc()
          })
          .all(),
        db.orm.public.AiSearchLog.where({ userId })
          .select('prompt', 'keywords', 'locale', 'resultCount', 'createdAt')
          .orderBy((log) => {
            return log.createdAt.desc()
          })
          .all(),
        db.orm.public.ActivityEvent.where({ userId })
          .select(
            'type',
            'createdAt',
            'memeId',
            'ipAddress',
            'country',
            'userAgent',
            'metadata',
            'format'
          )
          .orderBy((event) => {
            return event.createdAt.desc()
          })
          .all()
      ])

    authLogger.info({ userId }, 'User data exported')

    const locale = getLocale()

    return {
      profile: { ...profile, hasStripeAccount: stripeCustomerId !== null },
      accounts,
      sessions,
      bookmarks: bookmarks.map((bookmark) => {
        const { meme, createdAt } = requireRelated(bookmark, 'meme')

        return { memeTitle: localizeMeme(meme, locale).title, createdAt }
      }),
      subscriptions,
      studioGenerations,
      aiSearchLogs,
      activityEvents
    }
  })
