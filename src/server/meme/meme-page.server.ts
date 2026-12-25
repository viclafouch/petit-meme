import { createServerOnlyFn } from '@tanstack/react-start'
import type { MemeFullData } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { CategoryFamily } from '~/db/generated/prisma/enums'

export type MemePageData = MemeFullData & {
  categoryIdsInFilingOrder: string[]
}

type MemePageRow = Omit<
  MemePageData,
  'video' | 'categories' | 'translations' | '_count'
> & {
  video: MemeFullData['video']
  categories: JsonMemeCategory[]
  translations: JsonTranslation<{ memeId: string; description: string }>[]
  bookmarkCount: number
}

type JsonDates = { createdAt: string; updatedAt: string }

type JsonTranslation<TExtra> = TExtra &
  JsonDates & { id: string; locale: string; title: string; keywords: string[] }

type JsonMemeCategory = {
  memeId: string
  categoryId: string
  createdAt: string
  category: JsonDates & {
    id: string
    title: string
    slug: string
    keywords: string[]
    family: CategoryFamily | null
    emoji: string | null
    translations: JsonTranslation<{ categoryId: string }>[]
  }
}

const toDates = <TValue extends JsonDates>(value: TValue) => {
  return {
    ...value,
    createdAt: new Date(value.createdAt),
    updatedAt: new Date(value.updatedAt)
  }
}

const findMemePageRow = (memeId: string) => {
  return prismaClient.$queryRaw<MemePageRow[]>`
    WITH meme_categories_in_scan_order AS MATERIALIZED (
      SELECT meme_id, category_id, created_at, row_number() OVER () AS position
      FROM meme_category
      WHERE meme_id = ${memeId}
    )
    SELECT
      m.id,
      m.title,
      m.video_id AS "videoId",
      m.view_count AS "viewCount",
      m.share_count AS "shareCount",
      m.download_count AS "downloadCount",
      m.tweet_url AS "tweetUrl",
      m.description,
      m.keywords,
      m.content_locale::text AS "contentLocale",
      m.created_at AS "createdAt",
      m.updated_at AS "updatedAt",
      m.published_at AS "publishedAt",
      m.status::text AS status,
      json_build_object(
        'id', v.id,
        'bunnyId', v.bunny_id,
        'duration', v.duration,
        'width', v.width,
        'height', v.height,
        'bunnyStatus', v.bunny_status
      ) AS video,
      COALESCE((
        SELECT json_agg(json_build_object(
          'memeId', mc.meme_id,
          'categoryId', mc.category_id,
          'createdAt', mc.created_at AT TIME ZONE 'UTC',
          'category', json_build_object(
            'id', c.id,
            'title', c.title,
            'slug', c.slug,
            'keywords', c.keywords,
            'family', c.family,
            'emoji', c.emoji,
            'createdAt', c.created_at AT TIME ZONE 'UTC',
            'updatedAt', c.updated_at AT TIME ZONE 'UTC',
            'translations', COALESCE((
              SELECT json_agg(json_build_object(
                'id', ct.id,
                'categoryId', ct.category_id,
                'locale', ct.locale,
                'title', ct.title,
                'keywords', ct.keywords,
                'createdAt', ct.created_at AT TIME ZONE 'UTC',
                'updatedAt', ct.updated_at AT TIME ZONE 'UTC'
              ) ORDER BY ct.ctid)
              FROM category_translation ct
              WHERE ct.category_id = c.id
            ), '[]')
          )
        ) ORDER BY mc.position)
        FROM meme_categories_in_scan_order mc
        JOIN category c ON c.id = mc.category_id
      ), '[]') AS categories,
      COALESCE((
        SELECT json_agg(json_build_object(
          'id', mt.id,
          'memeId', mt.meme_id,
          'locale', mt.locale,
          'title', mt.title,
          'description', mt.description,
          'keywords', mt.keywords,
          'createdAt', mt.created_at AT TIME ZONE 'UTC',
          'updatedAt', mt.updated_at AT TIME ZONE 'UTC'
        ) ORDER BY mt.locale)
        FROM meme_translation mt
        WHERE mt.meme_id = m.id
      ), '[]') AS translations,
      ARRAY(
        SELECT category_id
        FROM meme_category
        WHERE meme_id = m.id
        ORDER BY ctid
      ) AS "categoryIdsInFilingOrder",
      (
        SELECT count(*)::int FROM user_bookmark b WHERE b.meme_id = m.id
      ) AS "bookmarkCount"
    FROM meme m
    JOIN video v ON v.id = m.video_id
    WHERE m.id = ${memeId}
  `
}

export const findMemePageData = createServerOnlyFn(
  async (memeId: string): Promise<MemePageData | null> => {
    const [row] = await findMemePageRow(memeId)

    if (!row) {
      return null
    }

    const {
      video,
      categories,
      translations,
      categoryIdsInFilingOrder,
      bookmarkCount,
      ...meme
    } = row

    return {
      ...meme,
      video,
      categories: categories.map(({ category, ...memeCategory }) => {
        return {
          ...memeCategory,
          createdAt: new Date(memeCategory.createdAt),
          category: {
            ...toDates(category),
            translations: category.translations.map(toDates)
          }
        }
      }),
      translations: translations.map(toDates),
      _count: { bookmarkedBy: bookmarkCount },
      categoryIdsInFilingOrder
    }
  }
)
