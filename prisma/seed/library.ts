import { setTimeout as wait } from 'node:timers/promises'
import { z } from 'zod'
import { BUNNY_API_VIDEO_STATUS } from '~/constants/bunny'
import { DAY } from '~/constants/time'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import type { MemeStatus } from '~/db/enums'
import { processWithConcurrency } from '~/helpers/promise'
import { fetchWithZod } from '~/server/http/fetch.server'
import { replaceAllIndicesWithMemes } from '~/server/meme/meme-index-sync.server'
import { findAllMemeRecordRows } from '~/server/meme/meme-rows.server'
import {
  buildLibraryApiUrl,
  createVideo,
  getBunnyHeaders,
  uploadVideo
} from '~/server/platforms/bunny.server'
import {
  downloadProductionOriginal,
  type ProductionCategory,
  type ProductionMeme,
  type ProductionSource
} from './production-source'

const UPLOAD_CONCURRENCY = 3
const BUNNY_PAGE_SIZE = 1000
const ENCODING_WAIT = { pollIntervalMs: 10_000, timeoutMs: 2_700_000 } as const
const BUNNY_FAILED_STATUSES = new Set<number>([
  BUNNY_API_VIDEO_STATUS.ERROR,
  BUNNY_API_VIDEO_STATUS.UPLOAD_FAILED
])

export const copyCategories = async (categories: ProductionCategory[]) => {
  for (const { translations, ...category } of categories) {
    // oxlint-disable-next-line no-await-in-loop -- sequential creation keeps the production order
    await db.orm.public.Category.create({
      ...category,
      translations: (categoryTranslations) => {
        return categoryTranslations.create(translations)
      }
    })
  }
}

const buildDateShift = (memes: ProductionMeme[]) => {
  const latestPublishedAt = Math.max(
    ...memes.map(({ publishedAt, createdAt }) => {
      return (publishedAt ?? createdAt).getTime()
    })
  )

  return (date: Date) => {
    return new Date(date.getTime() + Date.now() - DAY - latestPublishedAt)
  }
}

type CopyMemesParams = {
  source: ProductionSource
  memes: ProductionMeme[]
  statusById: Map<string, MemeStatus>
}

export const copyMemes = async ({
  source,
  memes,
  statusById
}: CopyMemesParams) => {
  const shiftDate = buildDateShift(memes)

  await processWithConcurrency(
    memes,
    UPLOAD_CONCURRENCY,
    async (meme, index) => {
      const status = statusById.get(meme.id) ?? 'PUBLISHED'
      const original = await downloadProductionOriginal(
        source,
        meme.video.bunnyId
      )
      const { videoId } = await createVideo(meme.title)
      await uploadVideo(videoId, original)

      const categories = await db.orm.public.Category.where((category) => {
        return category.slug.in(meme.categorySlugs)
      })
        .select('id')
        .all()

      await db.orm.public.Meme.create({
        id: meme.id,
        title: meme.title,
        description: meme.description,
        keywords: meme.keywords,
        contentLocale: meme.contentLocale,
        tweetUrl: meme.tweetUrl,
        viewCount: meme.viewCount,
        shareCount: meme.shareCount,
        downloadCount: meme.downloadCount,
        status,
        createdAt: shiftDate(meme.createdAt),
        publishedAt:
          status === 'PENDING' || !meme.publishedAt
            ? null
            : shiftDate(meme.publishedAt),
        video: (video) => {
          return video.create({
            bunnyId: videoId,
            duration: meme.video.duration
          })
        },
        translations: (translations) => {
          return translations.create(meme.translations)
        },
        categories: (memeCategories) => {
          return categories.map(({ id }) => {
            return memeCategories.create({ categoryId: id })
          })
        }
      })

      console.log(`  [${index + 1}/${memes.length}] ${status} ${meme.title}`)

      return 'copied'
    }
  )
}

const BUNNY_LIBRARY_STATUS_SCHEMA = z.object({
  items: z.array(z.object({ guid: z.string(), status: z.number() }))
})

const readLibraryStatuses = async () => {
  try {
    const { items } = await fetchWithZod(
      BUNNY_LIBRARY_STATUS_SCHEMA,
      buildLibraryApiUrl(`/videos?itemsPerPage=${BUNNY_PAGE_SIZE}`),
      { method: 'GET', headers: getBunnyHeaders() }
    )

    return items
  } catch {
    console.warn('  Bunny did not answer, retrying next round')

    return []
  }
}

const markFinishedVideos = async () => {
  const items = await readLibraryStatuses()
  const failedVideo = items.find(({ status }) => {
    return BUNNY_FAILED_STATUSES.has(status)
  })

  if (failedVideo) {
    throw new Error(`Bunny failed to encode ${failedVideo.guid}`)
  }

  const finishedBunnyIds = items
    .filter(({ status }) => {
      return status === BUNNY_API_VIDEO_STATUS.FINISHED
    })
    .map(({ guid }) => {
      return guid
    })

  await db.orm.public.Video.where((video) => {
    return video.bunnyId.in(finishedBunnyIds)
  }).updateAndCount({ bunnyStatus: BUNNY_API_VIDEO_STATUS.FINISHED })
}

export const waitForEncodedVideos = async () => {
  const deadline = Date.now() + ENCODING_WAIT.timeoutMs

  while (Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- polling waits for Bunny between rounds
    await markFinishedVideos()

    // oxlint-disable-next-line no-await-in-loop -- polling waits for Bunny between rounds
    const encodingCount = await countRows(
      db.orm.public.Video.where((video) => {
        return video.bunnyStatus.neq(BUNNY_API_VIDEO_STATUS.FINISHED)
      })
    )

    if (encodingCount === 0) {
      return
    }

    console.log(`  ${encodingCount} videos still encoding`)

    // oxlint-disable-next-line no-await-in-loop -- polling waits for Bunny between rounds
    await wait(ENCODING_WAIT.pollIntervalMs)
  }

  throw new Error('Bunny did not encode every video in time')
}

export const indexPublishedMemes = async () => {
  const memes = await findAllMemeRecordRows()

  return replaceAllIndicesWithMemes(
    memes.filter(({ status }) => {
      return status === 'PUBLISHED'
    })
  )
}
