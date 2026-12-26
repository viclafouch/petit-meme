import { DEFAULT_MEME_TITLE, MEME_ALGOLIA_INCLUDE } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { MemeFillStatus, MemeStatus } from '~/db/generated/prisma/enums'
import {
  CONTENT_LOCALE_TO_LOCALE,
  REQUIRED_TRANSLATION_LOCALES,
  resolveCategoryTranslation
} from '~/helpers/i18n-content'
import { keepNewKeywords } from '~/helpers/keywords'
import { type Locale, locales } from '~/paraglide/runtime'
import {
  MEME_DRAFT_LOCALE,
  type MemeDraft,
  type MemeDraftTranslation,
  translateMemeDraft
} from '~/server/admin/ai-assist/meme-draft.server'

const FILL_TRANSLATION_TIMEOUT_MS = 120_000

type DraftTranslations = Partial<Record<Locale, MemeDraftTranslation>>

export const translateDraft = async (draft: MemeDraft) => {
  const requiredLocales = REQUIRED_TRANSLATION_LOCALES[draft.contentLocale]
  const targetLocales = requiredLocales.filter((locale) => {
    return locale !== MEME_DRAFT_LOCALE
  })
  const translations: DraftTranslations = { [MEME_DRAFT_LOCALE]: draft }

  if (targetLocales.length === 0) {
    return translations
  }

  const translated = await translateMemeDraft({
    sourceLocale: MEME_DRAFT_LOCALE,
    targetLocales,
    title: draft.title,
    description: draft.description,
    keywords: draft.keywords,
    timeoutMs: FILL_TRANSLATION_TIMEOUT_MS
  })

  return { ...translations, ...translated }
}

export const DRAFT_CATEGORY_SELECT = {
  id: true,
  slug: true,
  title: true,
  keywords: true,
  translations: { select: { locale: true, title: true, keywords: true } }
} as const satisfies Prisma.CategorySelect

type DraftCategory = Prisma.CategoryGetPayload<{
  select: typeof DRAFT_CATEGORY_SELECT
}>

type KeepNewDraftKeywordsParams = {
  translations: DraftTranslations
  chosenCategories: DraftCategory[]
}

export const keepNewDraftKeywords = ({
  translations,
  chosenCategories
}: KeepNewDraftKeywordsParams): DraftTranslations => {
  return Object.fromEntries(
    locales.flatMap((locale) => {
      const translation = translations[locale]

      if (!translation) {
        return []
      }

      const categoryTexts = chosenCategories.flatMap((category) => {
        const { title, keywords } = resolveCategoryTranslation({
          translations: category.translations,
          requestedLocale: locale,
          fallback: category
        })

        return [title, ...keywords]
      })
      const keywords = keepNewKeywords({
        keywords: translation.keywords,
        knownTexts: [
          translation.title,
          translation.description,
          ...categoryTexts
        ]
      })

      return [[locale, { ...translation, keywords }]]
    })
  )
}

const resolveTranslation = (
  translations: DraftTranslations,
  locale: Locale
) => {
  const translation = translations[locale]

  if (!translation) {
    throw new Error(`Missing the ${locale} record of the draft`)
  }

  return {
    title: translation.title,
    description: translation.description,
    keywords: translation.keywords
  }
}

type WriteFilledDraftParams = {
  memeId: string
  claimedAt: Date
  draft: MemeDraft
  translations: DraftTranslations
  categoryIds: string[]
}

export const writeFilledDraft = async ({
  memeId,
  claimedAt,
  draft,
  translations,
  categoryIds
}: WriteFilledDraftParams) => {
  const requiredLocales = REQUIRED_TRANSLATION_LOCALES[draft.contentLocale]
  const source = resolveTranslation(
    translations,
    CONTENT_LOCALE_TO_LOCALE[draft.contentLocale]
  )
  const records = requiredLocales.map((locale) => {
    return { locale, ...resolveTranslation(translations, locale) }
  })

  return prismaClient.$transaction(async (transaction) => {
    const { count } = await transaction.meme.updateMany({
      where: {
        id: memeId,
        status: MemeStatus.PENDING,
        title: DEFAULT_MEME_TITLE,
        fillStatus: MemeFillStatus.RUNNING,
        updatedAt: claimedAt
      },
      data: {
        ...source,
        contentLocale: draft.contentLocale,
        fillStatus: MemeFillStatus.FILLED,
        fillDoubt: draft.doubt
      }
    })

    if (count === 0) {
      return null
    }

    await transaction.memeTranslation.deleteMany({
      where: { memeId, locale: { notIn: [...requiredLocales] } }
    })

    for (const { locale, ...record } of records) {
      await transaction.memeTranslation.upsert({
        where: { memeId_locale: { memeId, locale } },
        update: record,
        create: { memeId, locale, ...record }
      })
    }

    await transaction.memeCategory.createMany({
      data: categoryIds.map((categoryId) => {
        return { memeId, categoryId }
      }),
      skipDuplicates: true
    })

    return transaction.meme.findUniqueOrThrow({
      where: { id: memeId },
      include: MEME_ALGOLIA_INCLUDE
    })
  })
}

type StoreSuggestionParams = {
  memeId: string
  draft: MemeDraft
  translations: DraftTranslations
}

export const storeSuggestion = async ({
  memeId,
  draft,
  translations
}: StoreSuggestionParams) => {
  const fillSuggestion = Object.fromEntries(
    REQUIRED_TRANSLATION_LOCALES[draft.contentLocale].map((locale) => {
      return [locale, resolveTranslation(translations, locale)]
    })
  )
  const { count } = await prismaClient.meme.updateMany({
    where: { id: memeId, fillStatus: MemeFillStatus.RUNNING },
    data: {
      fillStatus: MemeFillStatus.FILLED,
      fillDoubt: draft.doubt,
      fillSuggestion
    }
  })

  return count === 1
}
