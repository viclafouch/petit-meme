import { createServerFn } from '@tanstack/react-start'
import { ADMIN_MEMES_FILTERS_SCHEMA } from '~/constants/meme'
import { db } from '~/db/client.server'
import {
  searchIndexedMemes,
  searchReadyDrafts
} from '~/server/admin/meme/meme-list.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import type { MemeRecord } from '~/server/meme/meme-index-sync.server'

export type AdminMemeRecord = MemeRecord & {
  bookmarkCount: number
}

export const listAdminMemes = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(ADMIN_MEMES_FILTERS_SCHEMA)
  .handler(async ({ data }) => {
    const search = {
      ...data,
      pageIndex: data.page === undefined ? 0 : data.page - 1
    }
    const { hits, page, totalPages } = data.ready
      ? await searchReadyDrafts(search)
      : await searchIndexedMemes(search)
    const memeIds = hits.map((hit) => {
      return hit.id
    })

    const bookmarkCounts = await db.orm.public.Bookmark.where((bookmark) => {
      return bookmark.memeId.in(memeIds)
    })
      .groupBy('memeId')
      .aggregate((aggregate) => {
        return { total: aggregate.count() }
      })

    const bookmarkCountByMemeId = new Map(
      bookmarkCounts.map((group) => {
        return [group.memeId, group.total] as const
      })
    )

    return {
      memes: hits.map((hit) => {
        return {
          ...hit,
          bookmarkCount: bookmarkCountByMemeId.get(hit.id) ?? 0
        } satisfies AdminMemeRecord
      }),
      query: data.query,
      page,
      totalPages
    }
  })
