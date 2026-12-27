import { z } from 'zod'
import { createServerOnlyFn } from '@tanstack/react-start'
import { MEME_TRANSLATION_SELECT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import {
  resolveMemeTranslation,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import type { Locale } from '~/paraglide/runtime'
import { CATEGORIES_CACHE_TAG } from '~/server/category/category.server'
import {
  getLibraryCache,
  refreshEveryLocale,
  TWO_NIGHTLY_SYNCS_TTL
} from '~/server/meme/library-cache.server'
import { buildVisibleMemeWhere } from '~/server/meme/published-meme.server'
import {
  EXPIRABLE_MAX_LOAD_MS,
  fetchThroughRuntimeCache,
  refreshRuntimeCache
} from '~/server/platforms/vercel-runtime-cache.server'

const LIBRARY_INDEX_SCHEMA = z.array(
  z.object({
    id: z.string(),
    title: z.string(),
    categorySlugs: z.array(z.string())
  })
)

const findLibraryIndex = async (locale: Locale) => {
  const memes = await prismaClient.meme.findMany({
    where: buildVisibleMemeWhere(VISIBLE_CONTENT_LOCALES[locale]),
    orderBy: [{ viewCount: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      title: true,
      description: true,
      contentLocale: true,
      translations: { select: MEME_TRANSLATION_SELECT },
      categories: { select: { category: { select: { slug: true } } } }
    }
  })

  return memes.map((meme) => {
    return {
      id: meme.id,
      title: resolveMemeTranslation({
        translations: meme.translations,
        contentLocale: meme.contentLocale,
        requestedLocale: locale,
        fallback: meme
      }).title,
      categorySlugs: meme.categories.map(({ category }) => {
        return category.slug
      })
    }
  })
}

export const toLibraryIndexCacheKey = (locale: Locale) => {
  return `library-index-${locale}`
}

const buildLibraryIndexCacheEntry = (locale: Locale) => {
  return {
    cache: getLibraryCache(),
    key: toLibraryIndexCacheKey(locale),
    schema: LIBRARY_INDEX_SCHEMA,
    maxLoadMs: EXPIRABLE_MAX_LOAD_MS,
    fetchFresh: () => {
      return findLibraryIndex(locale)
    },
    toOptions: () => {
      return { ttl: TWO_NIGHTLY_SYNCS_TTL, tags: [CATEGORIES_CACHE_TAG] }
    }
  }
}

export const readLibraryIndex = createServerOnlyFn((locale: Locale) => {
  return fetchThroughRuntimeCache(buildLibraryIndexCacheEntry(locale))
})

export const refreshLibraryIndex = createServerOnlyFn(() => {
  return refreshEveryLocale((locale) => {
    return refreshRuntimeCache(buildLibraryIndexCacheEntry(locale))
  })
})
