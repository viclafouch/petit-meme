import { z } from 'zod'
import { QueryClient } from '@tanstack/react-query'
import { createServerOnlyFn } from '@tanstack/react-start'
import { MINUTE, ONE_DAY_IN_SECONDS } from '~/constants/time'
import { db } from '~/db/client.server'
import { MemeStatus } from '~/db/enums'
import { VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import { type Locale, locales } from '~/paraglide/runtime'
import {
  CATEGORY_SCHEMA,
  getLibraryCache
} from '~/server/meme/library-cache.server'
import { buildVisibleMemeFilter } from '~/server/meme/published-meme.server'
import {
  fetchThroughRuntimeCache,
  refreshRuntimeCache
} from '~/server/platforms/vercel-runtime-cache.server'

const CATEGORY_LIST_SIZE = 100

export const findCategories = async () => {
  const categories = await db.orm.public.Category.include('translations')
    .include('memes', (memeCategories) => {
      return memeCategories
        .where((memeCategory) => {
          return memeCategory.meme.some({ status: MemeStatus.PUBLISHED })
        })
        .count()
    })
    .orderBy((category) => {
      return category.createdAt.desc()
    })
    .limit(CATEGORY_LIST_SIZE)
    .all()

  return categories.map(({ memes, ...category }) => {
    return { ...category, memeCount: memes }
  })
}

export type CategoryListItem = Awaited<
  ReturnType<typeof findCategories>
>[number]

const CATEGORIES_SCHEMA = z.array(
  CATEGORY_SCHEMA.extend({ memeCount: z.number() })
) satisfies z.ZodType<CategoryListItem[]>

const CATEGORY_MEME_COUNTS_SCHEMA = z.object({
  byCategoryId: z.record(z.string(), z.number())
})

const CATEGORIES_CACHE_TAG = 'categories'

const toCategoriesCacheOptions = () => {
  return { ttl: ONE_DAY_IN_SECONDS, tags: [CATEGORIES_CACHE_TAG] }
}

const findPublishedMemeCounts = async (locale: Locale) => {
  const groups = await db.orm.public.MemeCategory.where((memeCategory) => {
    return memeCategory.meme.some(
      buildVisibleMemeFilter(VISIBLE_CONTENT_LOCALES[locale])
    )
  })
    .groupBy('categoryId')
    .aggregate((aggregate) => {
      return { memeCount: aggregate.count() }
    })

  return {
    byCategoryId: Object.fromEntries(
      groups.map((group) => {
        return [group.categoryId, group.memeCount]
      })
    )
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
