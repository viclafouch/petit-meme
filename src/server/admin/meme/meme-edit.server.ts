import type { z } from 'zod'
import type { MEME_FORM_SCHEMA } from '~/constants/meme-form'
import type { MemeContentLocale } from '~/db/generated/prisma/enums'
import {
  CONTENT_LOCALE_TO_LOCALE,
  REQUIRED_TRANSLATION_LOCALES
} from '~/helpers/i18n-content'
import { normalizeKeywords } from '~/helpers/keywords'

export const computeCategoryDiff = (currentIds: string[], newIds: string[]) => {
  const currentSet = new Set(currentIds)
  const newSet = new Set(newIds)

  return {
    toAdd: newIds.filter((id) => {
      return !currentSet.has(id)
    }),
    toRemove: currentIds.filter((id) => {
      return !newSet.has(id)
    })
  }
}

type MemeFormTranslations = z.infer<typeof MEME_FORM_SCHEMA>['translations']

export const resolveSourceTranslation = (
  contentLocale: MemeContentLocale,
  translations: MemeFormTranslations
) => {
  const sourceLocale = CONTENT_LOCALE_TO_LOCALE[contentLocale]

  return translations[sourceLocale]
}

type BuildTranslationUpsertsParams = {
  memeId: string
  contentLocale: MemeContentLocale
  translations: MemeFormTranslations
}

export const buildTranslationUpserts = ({
  memeId,
  contentLocale,
  translations
}: BuildTranslationUpsertsParams) => {
  const requiredLocales = REQUIRED_TRANSLATION_LOCALES[contentLocale]

  return requiredLocales.map((locale) => {
    const data = translations[locale]
    const normalizedKeywords = normalizeKeywords(data.keywords)

    return {
      where: { memeId_locale: { memeId, locale } },
      update: {
        title: data.title,
        description: data.description,
        keywords: normalizedKeywords
      },
      create: {
        locale,
        title: data.title,
        description: data.description,
        keywords: normalizedKeywords
      }
    }
  })
}
