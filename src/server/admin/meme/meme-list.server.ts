import { optionalFilters } from '@prisma/orm-postgres/orm-client'
import { type AdminMemesFilters, MEMES_PER_PAGE } from '~/constants/meme'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { toContainsPattern } from '~/db/like-pattern.server'
import { baseLocale } from '~/paraglide/runtime'
import { READY_MEME_DRAFT } from '~/server/admin/ai-assist/meme-fill.server'
import { buildMemeRecord } from '~/server/meme/meme-index-sync.server'
import { searchAdminMemes } from '~/server/meme/meme-index.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'
import {
  resolveAlgoliaIndexName,
  resolveAlgoliaReplicaCreated
} from '~/server/platforms/algolia.server'

type AdminMemesSearch = AdminMemesFilters & {
  pageIndex: number
}

export const searchReadyDrafts = async ({
  pageIndex,
  ...filters
}: AdminMemesSearch) => {
  const { contentLocale, query } = filters
  const drafts = db.orm.public.Meme.where(READY_MEME_DRAFT)
    .with(optionalFilters({ contentLocale }))
    .with((memes) => {
      return (
        query &&
        memes.where((meme) => {
          return meme.title.ilike(toContainsPattern(query))
        })
      )
    })
  const memes = await drafts
    .with(withRecord)
    .orderBy((meme) => {
      return meme.updatedAt.asc()
    })
    .offset(pageIndex * MEMES_PER_PAGE)
    .limit(MEMES_PER_PAGE)
    .all()
  const total = await countRows(drafts)

  return {
    hits: memes.map((meme) => {
      return buildMemeRecord(toMemeRecordRow(meme), baseLocale)
    }),
    page: pageIndex,
    totalPages: Math.ceil(total / MEMES_PER_PAGE)
  }
}

export const searchIndexedMemes = ({
  pageIndex,
  ...filters
}: AdminMemesSearch) => {
  const filterParts = [
    filters.status === undefined ? undefined : `status:${filters.status}`,
    filters.contentLocale === undefined
      ? undefined
      : `contentLocale:${filters.contentLocale}`
  ].filter(Boolean)

  return searchAdminMemes({
    indexName: filters.query
      ? resolveAlgoliaIndexName(baseLocale)
      : resolveAlgoliaReplicaCreated(baseLocale),
    query: filters.query,
    page: pageIndex,
    hitsPerPage: MEMES_PER_PAGE,
    filters: filterParts.length > 0 ? filterParts.join(' AND ') : undefined
  })
}
