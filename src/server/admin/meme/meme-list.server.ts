import {
  type AdminMemesFilters,
  MEME_ALGOLIA_INCLUDE,
  MEMES_PER_PAGE
} from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { baseLocale } from '~/paraglide/runtime'
import { READY_MEME_DRAFT_WHERE } from '~/server/admin/ai-assist/meme-fill.server'
import { buildMemeRecord } from '~/server/meme/meme-index-sync.server'
import { searchAdminMemes } from '~/server/meme/meme-index.server'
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
  const where = {
    ...READY_MEME_DRAFT_WHERE,
    contentLocale: filters.contentLocale,
    title: filters.query
      ? { contains: filters.query, mode: 'insensitive' }
      : undefined
  } satisfies Prisma.MemeWhereInput
  const memes = await prismaClient.meme.findMany({
    where,
    include: MEME_ALGOLIA_INCLUDE,
    orderBy: { updatedAt: 'asc' },
    skip: pageIndex * MEMES_PER_PAGE,
    take: MEMES_PER_PAGE
  })
  const total = await prismaClient.meme.count({ where })

  return {
    hits: memes.map((meme) => {
      return buildMemeRecord(meme, baseLocale)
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
