import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { DEFAULT_MEME_TITLE } from '~/constants/meme'
import { db } from '~/db/client.server'
import { MemeFillStatus, MemeStatus } from '~/db/enums'
import {
  CONTENT_LOCALE_TO_LOCALE,
  REQUIRED_TRANSLATION_LOCALES,
  resolveCategoryTranslation
} from '~/helpers/i18n-content'
import { keepNewKeywords } from '~/helpers/keywords'
import { processOneByOne } from '~/helpers/promise'
import { type Locale, locales } from '~/paraglide/runtime'
import {
  MEME_DRAFT_LOCALE,
  type MemeDraft,
  type MemeDraftTranslation,
  translateMemeDraft
} from '~/server/admin/ai-assist/meme-draft.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'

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

export const buildDraftCategories = () => {
  return db.orm.public.Category.select(
    'id',
    'slug',
    'title',
    'keywords'
  ).include('translations', (translations) => {
    return translations.select('locale', 'title', 'keywords')
  })
}

type DraftCategory = ResultType<ReturnType<typeof buildDraftCategories>>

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

  return db.transaction(async (transaction) => {
    const {
      Meme: memes,
      MemeCategory,
      MemeTranslation
    } = transaction.orm.public
    const writtenCount = await memes
      .where({
        id: memeId,
        status: MemeStatus.PENDING,
        title: DEFAULT_MEME_TITLE,
        fillStatus: MemeFillStatus.RUNNING,
        updatedAt: claimedAt
      })
      .updateAndCount({
        ...source,
        contentLocale: draft.contentLocale,
        fillStatus: MemeFillStatus.FILLED,
        fillDoubt: draft.doubt
      })

    if (writtenCount === 0) {
      return null
    }

    await MemeTranslation.where({ memeId })
      .where((translation) => {
        return translation.locale.notIn(requiredLocales)
      })
      .deleteAndCount()

    await processOneByOne(records, ({ locale, ...record }) => {
      return MemeTranslation.upsert({
        create: { memeId, locale, ...record },
        update: record,
        conflictOn: ['memeId', 'locale']
      })
    })

    await MemeCategory.createAndCount(
      categoryIds.map((categoryId) => {
        return { memeId, categoryId }
      }),
      { onConflict: 'skip' }
    )

    return toMemeRecordRow(
      await memes.with(withRecord).where({ id: memeId }).firstOrThrow()
    )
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
  const storedCount = await db.orm.public.Meme.where({
    id: memeId,
    fillStatus: MemeFillStatus.RUNNING
  }).updateAndCount({
    fillStatus: MemeFillStatus.FILLED,
    fillDoubt: draft.doubt,
    fillSuggestion
  })

  return storedCount === 1
}
