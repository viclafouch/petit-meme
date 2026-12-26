import { z } from 'zod'
import { GENERIC_MEME_WORDS, type MemeAlgoliaData } from '~/constants/meme'
import type { MemeContentLocale } from '~/db/generated/prisma/enums'
import { removeDuplicates } from '~/helpers/array'
import {
  CONTENT_LOCALE_TO_LOCALE,
  CONTENT_LOCALE_TO_SITE_LOCALES,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import { splitIntoSearchWords } from '~/helpers/keywords'
import type { Locale } from '~/paraglide/runtime'
import { buildMemeRecord } from '~/server/meme/meme-index-sync.server'
import {
  buildAlgoliaPublishedFilter,
  getAlgoliaRecommendClient,
  resolveAlgoliaIndexName
} from '~/server/platforms/algolia.server'

const RECOMMENDATIONS_SCHEMA = z.array(z.object({ objectID: z.string() }))

const resolveSourceIndexLocale = (
  contentLocale: MemeContentLocale,
  locale: Locale
) => {
  return CONTENT_LOCALE_TO_SITE_LOCALES[contentLocale].includes(locale)
    ? locale
    : CONTENT_LOCALE_TO_LOCALE[contentLocale]
}

const readSubjectWords = (meme: MemeAlgoliaData, locale: Locale) => {
  const { keywords, categoryTitles } = buildMemeRecord(meme, locale)
  const words = [...keywords, ...categoryTitles].flatMap(splitIntoSearchWords)

  return removeDuplicates(words).filter((word) => {
    return !GENERIC_MEME_WORDS.has(word)
  })
}

type RecommendRelatedMemeIdsParams = {
  meme: MemeAlgoliaData
  locale: Locale
  count: number
}

export const recommendRelatedMemeIds = async ({
  meme,
  locale,
  count
}: RecommendRelatedMemeIdsParams) => {
  const indexLocale = resolveSourceIndexLocale(meme.contentLocale, locale)
  const subjectWords = readSubjectWords(meme, indexLocale)
  const visibleIdsOnly = {
    filters: buildAlgoliaPublishedFilter(VISIBLE_CONTENT_LOCALES[locale]),
    attributesToRetrieve: ['objectID']
  }

  const response = await getAlgoliaRecommendClient().getRecommendations({
    requests: [
      {
        indexName: resolveAlgoliaIndexName(indexLocale),
        model: 'related-products',
        objectID: meme.id,
        threshold: 0,
        maxRecommendations: count,
        queryParameters: visibleIdsOnly,
        fallbackParameters: {
          ...visibleIdsOnly,
          query: subjectWords.join(' '),
          optionalWords: subjectWords
        }
      }
    ]
  })

  return RECOMMENDATIONS_SCHEMA.parse(response.results[0]?.hits ?? []).map(
    ({ objectID }) => {
      return objectID
    }
  )
}
