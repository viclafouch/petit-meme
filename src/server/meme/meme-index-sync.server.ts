import type { MemeAlgoliaData } from '~/constants/meme'
import {
  CONTENT_LOCALE_TO_SITE_LOCALES,
  resolveCategoryTranslation,
  resolveMemeTranslation,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import { buildVideoImageUrl } from '~/lib/bunny-public-urls'
import { locales, type Locale } from '~/paraglide/runtime'
import {
  getAlgoliaAdminClient,
  resolveAlgoliaIndexName
} from '~/server/platforms/algolia.server'

export type MemeRecord = ReturnType<typeof buildMemeRecord>

export const buildMemeRecord = (meme: MemeAlgoliaData, locale: Locale) => {
  const resolved = resolveMemeTranslation({
    translations: meme.translations,
    contentLocale: meme.contentLocale,
    requestedLocale: locale,
    fallback: meme
  })

  const resolvedCategories = meme.categories.map(({ category }) => {
    return {
      slug: category.slug,
      ...resolveCategoryTranslation({
        translations: category.translations,
        requestedLocale: locale,
        fallback: category
      })
    }
  })

  return {
    objectID: meme.id,
    id: meme.id,
    title: resolved.title,
    description: resolved.description,
    keywords: resolved.keywords,
    contentLocale: meme.contentLocale,
    status: meme.status,
    viewCount: meme.viewCount,
    shareCount: meme.shareCount,
    downloadCount: meme.downloadCount,
    tweetUrl: meme.tweetUrl,
    videoId: meme.videoId,
    createdAt: meme.createdAt,
    updatedAt: meme.updatedAt,
    publishedAt: meme.publishedAt,
    video: {
      id: meme.video.id,
      bunnyId: meme.video.bunnyId,
      duration: meme.video.duration,
      width: meme.video.width,
      height: meme.video.height,
      bunnyStatus: meme.video.bunnyStatus
    },
    categoryTitles: resolvedCategories.map(({ title }) => {
      return title
    }),
    categoryKeywords: resolvedCategories.map(({ keywords }) => {
      return keywords
    }),
    categorySlugs: resolvedCategories.map(({ slug }) => {
      return slug
    }),
    categoryCount: meme.categories.length,
    imageURL: buildVideoImageUrl(meme.video.bunnyId),
    createdAtTime: meme.createdAt.getTime(),
    publishedAtTime: meme.publishedAt?.getTime()
  }
}

const deleteFromIndex = async (indexName: string, objectID: string) => {
  const { taskID } = await getAlgoliaAdminClient().deleteObject({
    indexName,
    objectID
  })

  return getAlgoliaAdminClient().waitForTask({ indexName, taskID })
}

export const syncMemeToAllIndices = async (meme: MemeAlgoliaData) => {
  const targetLocales = CONTENT_LOCALE_TO_SITE_LOCALES[meme.contentLocale]

  await Promise.all(
    locales.map(async (locale) => {
      const indexName = resolveAlgoliaIndexName(locale)

      if (!targetLocales.includes(locale)) {
        return deleteFromIndex(indexName, meme.id)
      }

      const { taskID } = await getAlgoliaAdminClient().saveObject({
        indexName,
        body: buildMemeRecord(meme, locale)
      })

      return getAlgoliaAdminClient().waitForTask({ indexName, taskID })
    })
  )
}

export const deleteMemeFromAllIndices = async (objectID: string) => {
  await Promise.all(
    locales.map((locale) => {
      return deleteFromIndex(resolveAlgoliaIndexName(locale), objectID)
    })
  )
}

export const replaceAllIndicesWithMemes = async (memes: MemeAlgoliaData[]) => {
  return Promise.all(
    locales.map(async (locale) => {
      const visibleLocales = VISIBLE_CONTENT_LOCALES[locale]
      const records = memes
        .filter((meme) => {
          return visibleLocales.includes(meme.contentLocale)
        })
        .map((meme) => {
          return buildMemeRecord(meme, locale)
        })

      await getAlgoliaAdminClient().replaceAllObjects({
        indexName: resolveAlgoliaIndexName(locale),
        objects: records
      })

      return { locale, count: records.length }
    })
  )
}
