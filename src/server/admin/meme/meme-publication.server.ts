import type { MemeAlgoliaData } from '~/constants/meme'
import { REQUIRED_MEME_TRANSLATION_SCHEMA } from '~/constants/meme-form'
import { db } from '~/db/client.server'
import type { Meme, MemeTranslation, Video } from '~/db/types'
import {
  findTranslationByLocale,
  REQUIRED_TRANSLATION_LOCALES
} from '~/helpers/i18n-content'
import { invalidateCategoriesCache } from '~/server/category/category.server'
import { throwUnprocessable } from '~/server/http/http.server'
import {
  refreshMemeInBackground,
  withdrawMeme
} from '~/server/meme/cached-meme.server'
import { findMissingMemeFiles } from '~/server/meme/meme-file.server'
import { syncMemeToAllIndices } from '~/server/meme/meme-index-sync.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { safeAlgoliaOp } from '~/server/platforms/algolia.server'

const INITIAL_VIEW_COUNT_MIN = 30
const INITIAL_VIEW_COUNT_MAX = 120

export const resolveGoLiveViewCount = (viewCount: number) => {
  if (viewCount > 0) {
    return viewCount
  }

  const range = INITIAL_VIEW_COUNT_MAX - INITIAL_VIEW_COUNT_MIN + 1

  return Math.floor(Math.random() * range) + INITIAL_VIEW_COUNT_MIN
}

type PublishableMeme = Pick<Meme, 'contentLocale'> & {
  translations: Pick<MemeTranslation, 'locale' | 'title'>[]
  video: Pick<Video, 'bunnyId'>
}

export const ensureMemeIsPublishable = async (meme: PublishableMeme) => {
  const untitledLocales = REQUIRED_TRANSLATION_LOCALES[
    meme.contentLocale
  ].filter((locale) => {
    const translation = findTranslationByLocale(meme.translations, locale)

    return !REQUIRED_MEME_TRANSLATION_SCHEMA.shape.title.validate(
      translation?.title
    )
  })

  if (untitledLocales.length > 0) {
    throwUnprocessable(
      `Impossible de publier : titre manquant (${untitledLocales.join(', ')})`
    )
  }

  const missingFiles = await findMissingMemeFiles(meme.video.bunnyId)

  if (missingFiles.length > 0) {
    throwUnprocessable(
      `Impossible de publier : fichier manquant (${missingFiles.join(', ')})`
    )
  }
}

export const takeMemeOffSite = async (meme: MemeAlgoliaData) => {
  const [isOffSite] = await Promise.all([
    withdrawMeme(meme.id),
    safeAlgoliaOp(syncMemeToAllIndices(meme))
  ])
  await Promise.all([invalidateAlgoliaCache(), invalidateCategoriesCache()])

  return isOffSite
}

export const putMemeOnSite = async (meme: MemeAlgoliaData) => {
  refreshMemeInBackground(meme.id)
  await safeAlgoliaOp(syncMemeToAllIndices(meme))
  await Promise.all([invalidateAlgoliaCache(), invalidateCategoriesCache()])
}

export const writeMemeStatus = async (
  memeId: string,
  changes: Pick<Meme, 'status' | 'publishedAt'> &
    Partial<Pick<Meme, 'viewCount'>>
) => {
  const meme = await db.orm.public.Meme.with(withRecord)
    .where({ id: memeId })
    .updateFirst(changes)

  return meme && toMemeRecordRow(meme)
}
