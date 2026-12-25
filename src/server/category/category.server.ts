import { createServerOnlyFn } from '@tanstack/react-start'
import { DAY, HOUR } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import type { Locale } from '~/paraglide/runtime'
import { buildVisibleMemeWhere } from '~/server/meme/published-meme.server'

const CATEGORIES_CACHE_TTL_MS = DAY
const CATEGORY_COUNTS_CACHE_TTL_MS = HOUR

const CATEGORY_LIST_INCLUDE = {
  translations: true,
  _count: {
    select: {
      memes: {
        where: { meme: { status: MemeStatus.PUBLISHED } }
      }
    }
  }
} as const satisfies Prisma.CategoryInclude

export const findCategories = () => {
  return prismaClient.category.findMany({
    take: 100,
    orderBy: { createdAt: 'desc' },
    include: CATEGORY_LIST_INCLUDE
  })
}

export type CategoryListItem = Awaited<
  ReturnType<typeof findCategories>
>[number]

const buildTtlCache = <TValue>(ttlMs: number) => {
  const entries = new Map<string, { value: TValue; expiresAt: number }>()

  return {
    readThrough: async (key: string, compute: () => Promise<TValue>) => {
      const cached = entries.get(key)

      if (cached && cached.expiresAt > Date.now()) {
        return cached.value
      }

      const value = await compute()

      entries.set(key, { value, expiresAt: Date.now() + ttlMs })

      return value
    },
    clear: () => {
      entries.clear()
    }
  }
}

const categoriesCache = buildTtlCache<CategoryListItem[]>(
  CATEGORIES_CACHE_TTL_MS
)

export const readCachedCategories = createServerOnlyFn(() => {
  return categoriesCache.readThrough('all', findCategories)
})

export const invalidateCategoriesCache = createServerOnlyFn(() => {
  categoriesCache.clear()
  categoryCountsCache.clear()
})

type CategoryMemeCounts = {
  byCategory: Map<string, number>
  total: number
}

const categoryCountsCache = buildTtlCache<CategoryMemeCounts>(
  CATEGORY_COUNTS_CACHE_TTL_MS
)

const findPublishedMemeCounts = async (
  locale: Locale
): Promise<CategoryMemeCounts> => {
  const visibleMemeWhere = buildVisibleMemeWhere(
    VISIBLE_CONTENT_LOCALES[locale]
  )
  const [groups, total] = await Promise.all([
    prismaClient.memeCategory.groupBy({
      by: ['categoryId'],
      where: { meme: visibleMemeWhere },
      _count: { _all: true }
    }),
    prismaClient.meme.count({ where: visibleMemeWhere })
  ])

  return {
    byCategory: new Map(
      groups.map((group) => {
        return [group.categoryId, group._count._all]
      })
    ),
    total
  }
}

export const readCachedCategoryMemeCounts = createServerOnlyFn(
  (locale: Locale) => {
    return categoryCountsCache.readThrough(locale, () => {
      return findPublishedMemeCounts(locale)
    })
  }
)
