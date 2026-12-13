import {
  MEME_LOCALIZABLE_INCLUDE,
  MEMES_PER_PAGE,
  type MemesSort
} from '~/constants/meme'
import { THIRTY_DAYS_MS } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { localizeMemes, VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import type { Locale } from '~/paraglide/runtime'
import { buildVisibleMemeWhere } from '~/server/meme/published-meme.server'
import {
  findMemesInOrder,
  findTrendingFirstPageIds
} from '~/server/meme/trending.server'

const SEARCH_TERM_SEPARATOR = /\s+/u

const buildTermWhere = (term: string): Prisma.MemeWhereInput => {
  const contains = { contains: term, mode: 'insensitive' } as const
  const keyword = term.toLowerCase()

  return {
    OR: [
      { title: contains },
      { description: contains },
      { keywords: { has: keyword } },
      {
        translations: {
          some: {
            OR: [
              { title: contains },
              { description: contains },
              { keywords: { has: keyword } }
            ]
          }
        }
      },
      {
        categories: {
          some: {
            category: {
              OR: [
                { title: contains },
                { translations: { some: { title: contains } } }
              ]
            }
          }
        }
      }
    ]
  }
}

const buildQueryWhere = (query: string | undefined) => {
  const terms = (query ?? '').split(SEARCH_TERM_SEPARATOR).filter(Boolean)

  return terms.map(buildTermWhere)
}

const ALGOLIA_CUSTOM_RANKING_ORDER_BY = [
  { viewCount: 'desc' },
  { shareCount: 'desc' },
  { downloadCount: 'desc' },
  { publishedAt: 'desc' },
  { id: 'asc' }
] as const satisfies Prisma.MemeOrderByWithRelationInput[]

const MEMES_ORDER_BY = {
  new: [{ publishedAt: 'desc' }, { id: 'asc' }],
  popular: ALGOLIA_CUSTOM_RANKING_ORDER_BY,
  relevance: ALGOLIA_CUSTOM_RANKING_ORDER_BY,
  trending: ALGOLIA_CUSTOM_RANKING_ORDER_BY
} as const satisfies Record<MemesSort, Prisma.MemeOrderByWithRelationInput[]>

type FindMemesPageParams = {
  locale: Locale
  where: Prisma.MemeWhereInput
  orderBy: Prisma.MemeOrderByWithRelationInput[]
  skip: number
}

const findMemesPage = async ({
  locale,
  where,
  orderBy,
  skip
}: FindMemesPageParams) => {
  const [memes, total] = await Promise.all([
    prismaClient.meme.findMany({
      where,
      orderBy,
      skip,
      take: MEMES_PER_PAGE,
      include: MEME_LOCALIZABLE_INCLUDE
    }),
    prismaClient.meme.count({ where })
  ])

  return { memes: localizeMemes(memes, locale), total }
}

export type ListLibraryMemesParams = {
  locale: Locale
  page: number
  sort: MemesSort
  query: string | undefined
  category: string | undefined
}

const listTrendingMemesFromDatabase = async (locale: Locale, page: number) => {
  const visibleWhere = buildVisibleMemeWhere(VISIBLE_CONTENT_LOCALES[locale])
  const firstPageIds = await findTrendingFirstPageIds(
    VISIBLE_CONTENT_LOCALES[locale]
  )

  if (page <= 1) {
    const [memes, total] = await Promise.all([
      findMemesInOrder(firstPageIds, locale),
      prismaClient.meme.count({ where: visibleWhere })
    ])

    return {
      memes,
      queryID: undefined,
      page: 1,
      total,
      hasNextPage: total > firstPageIds.length
    }
  }

  const skip = (page - 2) * MEMES_PER_PAGE
  const remaining = await findMemesPage({
    locale,
    where: { ...visibleWhere, id: { notIn: firstPageIds } },
    orderBy: MEMES_ORDER_BY.trending,
    skip
  })

  return {
    memes: remaining.memes,
    queryID: undefined,
    page,
    total: firstPageIds.length + remaining.total,
    hasNextPage: skip + MEMES_PER_PAGE < remaining.total
  }
}

export const listMemesFromDatabase = async ({
  locale,
  page,
  sort,
  query,
  category
}: ListLibraryMemesParams) => {
  if (sort === 'trending' && !query && !category) {
    return listTrendingMemesFromDatabase(locale, page)
  }

  const skip = (page - 1) * MEMES_PER_PAGE
  const { memes, total } = await findMemesPage({
    locale,
    where: {
      ...buildVisibleMemeWhere(VISIBLE_CONTENT_LOCALES[locale]),
      ...(category
        ? { categories: { some: { category: { slug: category } } } }
        : {}),
      AND: buildQueryWhere(query)
    },
    orderBy: MEMES_ORDER_BY[sort],
    skip
  })

  return {
    memes,
    queryID: undefined,
    page,
    total,
    hasNextPage: skip + MEMES_PER_PAGE < total
  }
}

export const countRecentMemesFromDatabase = (locale: Locale) => {
  return prismaClient.meme.count({
    where: {
      ...buildVisibleMemeWhere(VISIBLE_CONTENT_LOCALES[locale]),
      publishedAt: { gte: new Date(Date.now() - THIRTY_DAYS_MS) }
    }
  })
}
