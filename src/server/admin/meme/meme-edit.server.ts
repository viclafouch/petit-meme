import type { z } from 'zod'
import type { MEME_FORM_SCHEMA } from '~/constants/meme-form'
import { db } from '~/db/client.server'
import type { MemeContentLocale } from '~/db/enums'
import {
  CONTENT_LOCALE_TO_LOCALE,
  REQUIRED_TRANSLATION_LOCALES
} from '~/helpers/i18n-content'
import { normalizeKeywords } from '~/helpers/keywords'
import { processOneByOne } from '~/helpers/promise'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'

const computeCategoryDiff = (currentIds: string[], newIds: string[]) => {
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

const resolveSourceTranslation = (
  contentLocale: MemeContentLocale,
  translations: MemeFormTranslations
) => {
  const sourceLocale = CONTENT_LOCALE_TO_LOCALE[contentLocale]

  return translations[sourceLocale]
}

type MemeFormValues = z.infer<typeof MEME_FORM_SCHEMA> & { id: string }

export const writeMemeForm = (
  values: MemeFormValues,
  currentCategoryIds: string[]
) => {
  const memeId = values.id
  const { toAdd, toRemove } = computeCategoryDiff(
    currentCategoryIds,
    values.categoryIds
  )
  const source = resolveSourceTranslation(
    values.contentLocale,
    values.translations
  )
  const requiredLocales = REQUIRED_TRANSLATION_LOCALES[values.contentLocale]

  return db.transaction(async (transaction) => {
    const {
      Meme: memes,
      MemeCategory,
      MemeTranslation: memeTranslations
    } = transaction.orm.public

    await memes.where({ id: memeId }).updateAndCount({
      contentLocale: values.contentLocale,
      title: source.title,
      description: source.description,
      keywords: normalizeKeywords(source.keywords),
      tweetUrl: values.tweetUrl ?? null
    })

    await MemeCategory.where({ memeId })
      .where(({ categoryId }) => {
        return categoryId.in(toRemove)
      })
      .deleteAndCount()

    if (toAdd.length > 0) {
      await MemeCategory.createAndCount(
        toAdd.map((categoryId) => {
          return { memeId, categoryId }
        })
      )
    }

    await memeTranslations
      .where({ memeId })
      .where(({ locale }) => {
        return locale.notIn(requiredLocales)
      })
      .deleteAndCount()

    await processOneByOne([...requiredLocales], (locale) => {
      const { title, description, keywords } = values.translations[locale]
      const record = {
        title,
        description,
        keywords: normalizeKeywords(keywords)
      }

      return memeTranslations.upsert({
        create: { memeId, locale, ...record },
        update: record,
        conflictOn: ['memeId', 'locale']
      })
    })

    return toMemeRecordRow(
      await memes.with(withRecord).where({ id: memeId }).firstOrThrow()
    )
  })
}
