import { z } from 'zod'
import {
  CategoryFamily,
  MemeContentLocale,
  MemeStatus
} from '~/db/generated/prisma/enums'
import { openRuntimeCache } from '~/server/platforms/vercel-runtime-cache.server'

const NEVER_REUSED_SHAPE_VERSION = 1

export const getLibraryCache = () => {
  return openRuntimeCache(`library-v${NEVER_REUSED_SHAPE_VERSION}`)
}

const DATES = { createdAt: z.coerce.date(), updatedAt: z.coerce.date() }

export const CATEGORY_SCHEMA = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  keywords: z.array(z.string()),
  family: z.enum(CategoryFamily).nullable(),
  emoji: z.string().nullable(),
  ...DATES,
  translations: z.array(
    z.object({
      id: z.string(),
      categoryId: z.string(),
      locale: z.string(),
      title: z.string(),
      keywords: z.array(z.string()),
      ...DATES
    })
  )
})

export const MEME_CARD_SCHEMA = z.object({
  id: z.string(),
  title: z.string(),
  videoId: z.number(),
  viewCount: z.number(),
  shareCount: z.number(),
  downloadCount: z.number(),
  tweetUrl: z.string().nullable(),
  description: z.string(),
  keywords: z.array(z.string()),
  contentLocale: z.enum(MemeContentLocale),
  ...DATES,
  publishedAt: z.coerce.date().nullable(),
  status: z.enum(MemeStatus),
  video: z.object({
    id: z.number(),
    bunnyId: z.string(),
    duration: z.number(),
    width: z.number().nullable(),
    height: z.number().nullable(),
    bunnyStatus: z.number()
  })
})

export const MEME_PAGE_SCHEMA = MEME_CARD_SCHEMA.extend({
  categories: z.array(
    z.object({
      memeId: z.string(),
      categoryId: z.string(),
      createdAt: z.coerce.date(),
      category: CATEGORY_SCHEMA
    })
  ),
  translations: z.array(
    z.object({
      id: z.string(),
      memeId: z.string(),
      locale: z.string(),
      title: z.string(),
      description: z.string(),
      keywords: z.array(z.string()),
      ...DATES
    })
  ),
  _count: z.object({ bookmarkedBy: z.number() }),
  categoryIdsInFilingOrder: z.array(z.string())
})
