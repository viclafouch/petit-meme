import { z } from 'zod'
import { QueryClient } from '@tanstack/react-query'
import { createServerOnlyFn } from '@tanstack/react-start'
import { MINUTE, ONE_DAY_IN_SECONDS } from '~/constants/time'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import { type Locale, locales } from '~/paraglide/runtime'
import {
  CATEGORY_SCHEMA,
  getLibraryCache
} from '~/server/meme/library-cache.server'
import { buildVisibleMemeWhere } from '~/server/meme/published-meme.server'
import {
  fetchThroughRuntimeCache,
  refreshRuntimeCache
} from '~/server/platforms/vercel-runtime-cache.server'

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

const CATEGORIES_SCHEMA = z.array(
  CATEGORY_SCHEMA.extend({ _count: z.object({ memes: z.number() }) })
) satisfies z.ZodType<CategoryListItem[]>

const CATEGORY_MEME_COUNTS_SCHEMA = z.object({
  byCategoryId: z.record(z.string(), z.number()),
  total: z.number()
})

const CATEGORIES_CACHE_TAG = 'categories'

const toCategoriesCacheOptions = () => {
  return { ttl: ONE_DAY_IN_SECONDS, tags: [CATEGORIES_CACHE_TAG] }
}

const findPublishedMemeCounts = async (locale: Locale) => {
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
    byCategoryId: Object.fromEntries(
      groups.map((group) => {
        return [group.categoryId, group._count._all]
      })
    ),
    total
  }
}

const buildCategoriesCacheEntry = () => {
  return {
    cache: getLibraryCache(),
    key: 'categories',
    schema: CATEGORIES_SCHEMA,
    fetchFresh: findCategories,
    toOptions: toCategoriesCacheOptions
  }
}

const buildCategoryMemeCountsCacheEntry = (locale: Locale) => {
  return {
    cache: getLibraryCache(),
    key: `category-meme-counts-${locale}`,
    schema: CATEGORY_MEME_COUNTS_SCHEMA,
    fetchFresh: () => {
      return findPublishedMemeCounts(locale)
    },
    toOptions: toCategoriesCacheOptions
  }
}

const processMemory = new QueryClient({
  defaultOptions: { queries: { staleTime: MINUTE } }
})

export const readCachedCategories = createServerOnlyFn(() => {
  return processMemory.query({
    queryKey: ['categories'],
    queryFn: () => {
      return fetchThroughRuntimeCache(buildCategoriesCacheEntry())
    }
  })
})

export const readCachedCategoryMemeCounts = createServerOnlyFn(
  (locale: Locale) => {
    return processMemory.query({
      queryKey: ['category-meme-counts', locale],
      queryFn: () => {
        return fetchThroughRuntimeCache(
          buildCategoryMemeCountsCacheEntry(locale)
        )
      }
    })
  }
)

export const invalidateCategoriesCache = createServerOnlyFn(async () => {
  await getLibraryCache().expireTag(CATEGORIES_CACHE_TAG)
  await processMemory.invalidateQueries()
})

export const refreshCategoriesCache = createServerOnlyFn(async () => {
  await Promise.all([
    refreshRuntimeCache(buildCategoriesCacheEntry()),
    ...locales.map((locale) => {
      return refreshRuntimeCache(buildCategoryMemeCountsCacheEntry(locale))
    })
  ])
})
