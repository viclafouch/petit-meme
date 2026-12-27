import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import type { MemeAlgoliaData } from '~/constants/meme'
import { db } from '~/db/client.server'
import { requireRelated } from '~/db/require-related.server'
import type { Meme, MemeTranslation } from '~/db/types'

const MEME_FIELDS = [
  'id',
  'title',
  'videoId',
  'viewCount',
  'shareCount',
  'downloadCount',
  'tweetUrl',
  'description',
  'keywords',
  'contentLocale',
  'createdAt',
  'updatedAt',
  'publishedAt',
  'status'
] as const satisfies (keyof Meme)[]

export const MEME_TRANSLATION_FIELDS = [
  'locale',
  'title',
  'description'
] as const satisfies (keyof MemeTranslation)[]

export const withVideo = db.orm.public.Meme.fragment((memes) => {
  return memes.select(...MEME_FIELDS).include('video')
})

export const withLocalizedTexts = db.orm.public.Meme.fragment((memes) => {
  return memes.with(withVideo).include('translations', (translations) => {
    return translations.select(...MEME_TRANSLATION_FIELDS)
  })
})

export const withRecord = db.orm.public.Meme.fragment((memes) => {
  return memes
    .with(withVideo)
    .include('translations', (translations) => {
      return translations.orderBy((translation) => {
        return translation.locale.asc()
      })
    })
    .include('categories', (memeCategories) => {
      return memeCategories
        .include('category', (category) => {
          return category.include('translations')
        })
        .orderBy([
          (memeCategory) => {
            return memeCategory.createdAt.asc()
          },
          (memeCategory) => {
            return memeCategory.categoryId.asc()
          }
        ])
    })
})

export const toMemeRecordRow = <
  Row extends ResultType<ReturnType<typeof withRecord>>
>(
  meme: Row
) => {
  return {
    ...meme,
    categories: meme.categories.map((memeCategory) => {
      return requireRelated(memeCategory, 'category')
    })
  } satisfies MemeAlgoliaData
}

const RECORD_ROWS_BATCH_SIZE = 500

const findMemeRecordRowsAfter = async (
  lastMemeId?: string
): Promise<MemeAlgoliaData[]> => {
  const batch = await db.orm.public.Meme.with(withRecord)
    .orderBy((meme) => {
      return meme.id.asc()
    })
    .with((memes) => {
      return lastMemeId !== undefined && memes.cursor({ id: lastMemeId })
    })
    .limit(RECORD_ROWS_BATCH_SIZE)
    .all()
  const memes = batch.map(toMemeRecordRow)

  return batch.length < RECORD_ROWS_BATCH_SIZE
    ? memes
    : [...memes, ...(await findMemeRecordRowsAfter(batch.at(-1)?.id))]
}

export const findAllMemeRecordRows = () => {
  return findMemeRecordRowsAfter()
}
