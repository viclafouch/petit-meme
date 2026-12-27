import { randomInt } from 'node:crypto'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'
import { COOKIE_REELS_POSITION_KEY } from '~/constants/cookie'
import { RATE_LIMIT_REELS } from '~/constants/rate-limit'
import {
  MAX_REELS_SEED,
  REELS_CURSOR_SCHEMA,
  REELS_PAGE_SIZE,
  type ReelsCursor
} from '~/constants/reels'
import { db } from '~/db/client.server'
import type { MemeContentLocale } from '~/db/enums'
import { orderByIds } from '~/helpers/array'
import { localizeMeme, VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import { withDefaultMemeTitle } from '~/helpers/meme'
import { parseReelsPositionCookie, toNextReelsCursor } from '~/helpers/reels'
import { getLocale } from '~/paraglide/runtime'
import { withVideo } from '~/server/meme/meme-rows.server'
import { buildVisibleMemeFilter } from '~/server/meme/published-meme.server'
import { buildSignedStreamUrl } from '~/server/platforms/bunny.server'
import { createRateLimitMiddleware } from '~/server/rate-limit/rate-limit.middleware'

const findShuffledMemeIds = createServerOnlyFn(
  (
    { seed, offset }: NonNullable<ReelsCursor>,
    visibleContentLocales: MemeContentLocale[]
  ) => {
    return db.orm.public.Meme.where(
      buildVisibleMemeFilter(visibleContentLocales)
    )
      .select('id')
      .orderBy((meme, { fns }) => {
        return fns.raw`md5(${meme.id} || ${String(seed)})`
          .returns('pg/text@1')
          .asc()
      })
      .limit(REELS_PAGE_SIZE)
      .offset(offset)
      .all()
      .toArray()
  }
)

const findReelsPage = createServerOnlyFn(
  async (
    requestedCursor: NonNullable<ReelsCursor>,
    visibleContentLocales: MemeContentLocale[]
  ) => {
    const requestedIds = await findShuffledMemeIds(
      requestedCursor,
      visibleContentLocales
    )
    const nextShuffleCursor = toNextReelsCursor(requestedCursor, 0)

    if (requestedIds.length > 0 || nextShuffleCursor === null) {
      return { cursor: requestedCursor, shuffledIds: requestedIds }
    }

    return {
      cursor: nextShuffleCursor,
      shuffledIds: await findShuffledMemeIds(
        nextShuffleCursor,
        visibleContentLocales
      )
    }
  }
)

export const listReels = createServerFn({ method: 'GET' })
  .validator(REELS_CURSOR_SCHEMA)
  .middleware([createRateLimitMiddleware(RATE_LIMIT_REELS)])
  .handler(async ({ data }) => {
    const locale = getLocale()
    const { cursor, shuffledIds } = await findReelsPage(
      data ??
        parseReelsPositionCookie(getCookie(COOKIE_REELS_POSITION_KEY)) ?? {
          seed: randomInt(MAX_REELS_SEED),
          offset: 0
        },
      VISIBLE_CONTENT_LOCALES[locale]
    )

    const memeIds = shuffledIds.map(({ id }) => {
      return id
    })
    const memes = await db.orm.public.Meme.with(withVideo)
      .include('translations')
      .where((meme) => {
        return meme.id.in(memeIds)
      })
      .all()

    const reels = await Promise.all(
      orderByIds(memes, memeIds).map(async (meme) => {
        return {
          meme: withDefaultMemeTitle(localizeMeme(meme, locale)),
          streamUrl: await buildSignedStreamUrl(meme.video.bunnyId)
        }
      })
    )

    return {
      reels,
      cursor,
      signedAt: Date.now(),
      nextCursor: toNextReelsCursor(cursor, shuffledIds.length)
    }
  })
