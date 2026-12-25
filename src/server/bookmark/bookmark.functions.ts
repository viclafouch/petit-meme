import { z } from 'zod'
import { and, or } from '@prisma/orm-postgres/orm-client'
import { notFound } from '@tanstack/react-router'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { MEMES_PER_PAGE } from '~/constants/meme'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { ActivityEventType } from '~/db/enums'
import { requireRelated } from '~/db/require-related.server'
import type { Meme } from '~/db/types'
import { FREE_CAPS } from '~/helpers/cap'
import { localizeMemes } from '~/helpers/i18n-content'
import type { SessionUser } from '~/helpers/role'
import { authLogger } from '~/lib/logger'
import { getLocale } from '~/paraglide/runtime'
import { recordActivityEvent } from '~/server/activity/activity.server'
import { userRequiredMiddleware } from '~/server/auth/auth.middleware'
import {
  buildVisibleBookmarks,
  withLatestFirst
} from '~/server/bookmark/bookmark.server'
import { throwCapReached } from '~/server/cap/cap.server'
import { withLocalizedTexts } from '~/server/meme/meme-rows.server'
import { matchIsUserPremium } from '~/server/subscription/subscription.server'

type CreateUserBookmarkParams = {
  user: SessionUser
  memeId: Meme['id']
}

const BOOKMARKS_PAGE_SCHEMA = z.object({
  page: z.number().int().min(1),
  after: z.object({ createdAt: z.iso.datetime(), id: z.string() }).nullable()
})

export type BookmarksPageParam = z.infer<typeof BOOKMARKS_PAGE_SCHEMA>

export const listBookmarkIds = createServerFn({ method: 'GET' })
  .middleware([userRequiredMiddleware])
  .handler(async ({ context }) => {
    const bookmarks = await buildVisibleBookmarks(db, context.user.id)
      .with(withLatestFirst)
      .select('memeId')
      .all()

    return bookmarks.map((bookmark) => {
      return bookmark.memeId
    })
  })

export const listBookmarks = createServerFn({ method: 'GET' })
  .validator((data) => {
    return BOOKMARKS_PAGE_SCHEMA.parse(data)
  })
  .middleware([userRequiredMiddleware])
  .handler(async ({ data: { page, after }, context }) => {
    const visibleBookmarks = buildVisibleBookmarks(db, context.user.id)
    const [total, bookmarks] = await Promise.all([
      countRows(visibleBookmarks),
      visibleBookmarks
        .with((rows) => {
          return (
            after &&
            rows.where(({ createdAt, id }) => {
              const lastCreatedAt = new Date(after.createdAt)

              return or(
                createdAt.lt(lastCreatedAt),
                and(createdAt.eq(lastCreatedAt), id.lt(after.id))
              )
            })
          )
        })
        .with(withLatestFirst)
        .select('id', 'createdAt')
        .include('meme', (meme) => {
          return meme.with(withLocalizedTexts)
        })
        .limit(MEMES_PER_PAGE + 1)
        .all()
    ])
    const pageBookmarks = bookmarks.slice(0, MEMES_PER_PAGE)
    const lastBookmark = pageBookmarks.at(-1)
    const memes = pageBookmarks.map((bookmark) => {
      return requireRelated(bookmark, 'meme').meme
    })

    return {
      memes: localizeMemes(memes, getLocale()),
      page,
      total,
      next:
        bookmarks.length > MEMES_PER_PAGE && lastBookmark
          ? {
              page: page + 1,
              after: {
                createdAt: lastBookmark.createdAt.toISOString(),
                id: lastBookmark.id
              }
            }
          : null
    }
  })

const BOOKMARK_UPDATE_SCHEMA = z.object({
  memeId: z.string(),
  isBookmarked: z.boolean()
})

const createUserBookmark = createServerOnlyFn(
  async ({ user, memeId }: CreateUserBookmarkParams) => {
    return db.transaction(async (transaction) => {
      const bookmark = await transaction.orm.public.Bookmark.where({
        userId: user.id,
        memeId
      })
        .select('id')
        .first()

      if (bookmark) {
        return { isCreated: false }
      }

      const bookmarkCount = await countRows(
        buildVisibleBookmarks(transaction, user.id)
      )

      if (
        bookmarkCount >= FREE_CAPS.bookmark &&
        !(await matchIsUserPremium(user))
      ) {
        authLogger.warn({ userId: user.id }, 'Bookmark limit reached')

        return throwCapReached('bookmark')
      }

      await transaction.orm.public.Bookmark.create({ userId: user.id, memeId })

      return { isCreated: true }
    })
  }
)

export const updateBookmark = createServerFn({ method: 'POST' })
  .validator((data) => {
    return BOOKMARK_UPDATE_SCHEMA.parse(data)
  })
  .middleware([userRequiredMiddleware])
  .handler(async ({ data: { memeId, isBookmarked }, context }) => {
    if (!isBookmarked) {
      await db.orm.public.Bookmark.where({
        userId: context.user.id,
        memeId
      }).deleteAndCount()

      return { isBookmarked }
    }

    const meme = await db.orm.public.Meme.whereUnique({ id: memeId })
      .select('id')
      .first()

    if (!meme) {
      throw notFound()
    }

    const { isCreated } = await createUserBookmark({
      user: context.user,
      memeId
    })

    if (isCreated) {
      recordActivityEvent({
        type: ActivityEventType.BOOKMARK_ADDED,
        actor: context.user,
        headers: getRequest().headers,
        memeId
      })
    }

    return { isBookmarked }
  })
