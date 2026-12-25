import { z } from 'zod'
import { optionalFilters } from '@prisma/orm-postgres/orm-client'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { HTTP_STATUS } from '~/constants/http'
import {
  ADMIN_MEMES_FILTERS_SCHEMA,
  type AdminMemesFilters,
  type MemeAlgoliaData,
  MEMES_PER_PAGE
} from '~/constants/meme'
import {
  MEME_FORM_SCHEMA,
  PUBLISHABLE_MEME_FORM_SCHEMA,
  REQUIRED_MEME_TRANSLATION_SCHEMA
} from '~/constants/meme-form'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { matchIsUniqueViolation } from '~/db/database-error.server'
import { type MemeContentLocale, MemeStatus } from '~/db/enums'
import { toContainsPattern } from '~/db/like-pattern.server'
import type { Meme, MemeTranslation, Video } from '~/db/types'
import {
  CONTENT_LOCALE_TO_LOCALE,
  findTranslationByLocale,
  REQUIRED_TRANSLATION_LOCALES
} from '~/helpers/i18n-content'
import { normalizeKeywords } from '~/helpers/keywords'
import { adminLogger } from '~/lib/logger'
import { baseLocale } from '~/paraglide/runtime'
import { READY_MEME_DRAFT } from '~/server/admin/ai-assist/meme-fill.server'
import { logAuditAction } from '~/server/admin/audit/audit.server'
import {
  throwMemeNotFound,
  throwMemeStillCached
} from '~/server/admin/meme/meme.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { invalidateCategoriesCache } from '~/server/category/category.server'
import { throwUnprocessable, throwWithStatus } from '~/server/http/http.server'
import {
  refreshMemeInBackground,
  withdrawMeme
} from '~/server/meme/cached-meme.server'
import {
  deleteMemeFiles,
  findMissingMemeFiles
} from '~/server/meme/meme-file.server'
import {
  buildMemeRecord,
  deleteMemeFromAllIndices,
  searchAdminMemes,
  syncMemeToAllIndices,
  type MemeRecord
} from '~/server/meme/meme-index.server'
import { findMemePageData } from '~/server/meme/meme-page.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import {
  resolveAlgoliaIndexName,
  resolveAlgoliaReplicaCreated,
  safeAlgoliaOp
} from '~/server/platforms/algolia.server'

export const getAdminMeme = createServerFn({ method: 'GET' })
  .validator(z.string())
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId }) => {
    const meme = await findMemePageData(memeId)

    if (!meme) {
      throw notFound()
    }

    return meme
  })

export const getAdminVideoStatus = createServerFn({ method: 'GET' })
  .validator((data) => {
    return z.number().parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: videoId }) => {
    const video = await db.orm.public.Video.whereUnique({ id: videoId })
      .select('bunnyStatus')
      .first()

    if (!video) {
      throw notFound()
    }

    return { status: video.bunnyStatus }
  })

const INITIAL_VIEW_COUNT_MIN = 30
const INITIAL_VIEW_COUNT_MAX = 120

const resolveGoLiveViewCount = (viewCount: number) => {
  if (viewCount > 0) {
    return viewCount
  }

  const range = INITIAL_VIEW_COUNT_MAX - INITIAL_VIEW_COUNT_MIN + 1

  return Math.floor(Math.random() * range) + INITIAL_VIEW_COUNT_MIN
}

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

const writeMemeForm = (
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

    for (const locale of requiredLocales) {
      const { title, description, keywords } = values.translations[locale]
      const record = {
        title,
        description,
        keywords: normalizeKeywords(keywords)
      }

      // oxlint-disable-next-line no-await-in-loop -- writes in one transaction run one after the other
      await memeTranslations.upsert({
        create: { memeId, locale, ...record },
        update: record,
        conflictOn: ['memeId', 'locale']
      })
    }

    return toMemeRecordRow(
      await memes.with(withRecord).where({ id: memeId }).firstOrThrow()
    )
  })
}

export const updateMeme = createServerFn({ method: 'POST' })
  .validator((data) => {
    return MEME_FORM_SCHEMA.extend({ id: z.string() }).parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: values, context }) => {
    const meme = await db.orm.public.Meme.whereUnique({ id: values.id })
      .select('status')
      .include('categories')
      .first()

    if (!meme) {
      adminLogger.warn({ memeId: values.id }, 'Meme not found for edit')

      return throwMemeNotFound()
    }

    const isPublished = meme.status === MemeStatus.PUBLISHED

    if (
      isPublished &&
      !PUBLISHABLE_MEME_FORM_SCHEMA.safeParse(values).success
    ) {
      return throwUnprocessable(
        'Un Meme en ligne garde un titre dans chaque langue'
      )
    }

    const currentCategoryIds = meme.categories.map(({ categoryId }) => {
      return categoryId
    })
    const memeUpdated = await writeMemeForm(values, currentCategoryIds).catch(
      (error: unknown) => {
        if (matchIsUniqueViolation(error)) {
          return throwWithStatus(
            HTTP_STATUS.CONFLICT,
            new Error('Ce tweet appartient déjà à un autre Meme', {
              cause: error
            })
          )
        }

        throw error
      }
    )

    if (isPublished) {
      refreshMemeInBackground(memeUpdated.id)
    }

    await safeAlgoliaOp(syncMemeToAllIndices(memeUpdated))

    if (isPublished) {
      await Promise.all([invalidateAlgoliaCache(), invalidateCategoriesCache()])
    }

    void logAuditAction({
      action: 'edit',
      actingAdminId: context.user.id,
      targetId: memeUpdated.id,
      targetType: 'meme',
      metadata: { title: memeUpdated.title }
    })

    adminLogger.info({ memeId: memeUpdated.id }, 'Meme edited')

    return { id: memeUpdated.id }
  })

type PublishableMeme = Pick<Meme, 'contentLocale'> & {
  translations: Pick<MemeTranslation, 'locale' | 'title'>[]
  video: Pick<Video, 'bunnyId'>
}

const ensureMemeIsPublishable = async (meme: PublishableMeme) => {
  const untitledLocales = REQUIRED_TRANSLATION_LOCALES[
    meme.contentLocale
  ].filter((locale) => {
    const translation = findTranslationByLocale(meme.translations, locale)

    return !REQUIRED_MEME_TRANSLATION_SCHEMA.shape.title.safeParse(
      translation?.title
    ).success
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

const takeMemeOffSite = async (meme: MemeAlgoliaData) => {
  const [isOffSite] = await Promise.all([
    withdrawMeme(meme.id),
    safeAlgoliaOp(syncMemeToAllIndices(meme))
  ])
  await Promise.all([invalidateAlgoliaCache(), invalidateCategoriesCache()])

  return isOffSite
}

const putMemeOnSite = async (meme: MemeAlgoliaData) => {
  refreshMemeInBackground(meme.id)
  await safeAlgoliaOp(syncMemeToAllIndices(meme))
  await Promise.all([invalidateAlgoliaCache(), invalidateCategoriesCache()])
}

const writeMemeStatus = async (
  memeId: string,
  changes: Pick<Meme, 'status' | 'publishedAt'> &
    Partial<Pick<Meme, 'viewCount'>>
) => {
  const meme = await db.orm.public.Meme.with(withRecord)
    .where({ id: memeId })
    .updateFirst(changes)

  return meme && toMemeRecordRow(meme)
}

export const updateMemeStatus = createServerFn({ method: 'POST' })
  .validator((data) => {
    return z.object({ id: z.string(), status: z.enum(MemeStatus) }).parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data, context }) => {
    const meme = await db.orm.public.Meme.whereUnique({ id: data.id })
      .select('status', 'title', 'viewCount', 'contentLocale')
      .include('translations')
      .include('video')
      .first()

    if (!meme) {
      adminLogger.warn({ memeId: data.id }, 'Meme not found for status change')

      return throwMemeNotFound()
    }

    const isGoingLive = data.status === MemeStatus.PUBLISHED

    const isLeavingSite = !isGoingLive && meme.status === MemeStatus.PUBLISHED
    const shouldRetryWithdrawal =
      !isGoingLive && meme.status === MemeStatus.ARCHIVED

    if (shouldRetryWithdrawal && !(await withdrawMeme(data.id))) {
      return throwMemeStillCached('Rejeter')
    }

    if (meme.status === data.status) {
      return { id: data.id }
    }

    if (isGoingLive) {
      await ensureMemeIsPublishable(meme)
    }

    const memeUpdated = await writeMemeStatus(data.id, {
      status: data.status,
      publishedAt: isGoingLive ? new Date() : null,
      viewCount: isGoingLive
        ? resolveGoLiveViewCount(meme.viewCount)
        : meme.viewCount
    })

    if (!memeUpdated) {
      return throwMemeNotFound()
    }

    const isOffSite = !isLeavingSite || (await takeMemeOffSite(memeUpdated))

    if (isGoingLive) {
      await putMemeOnSite(memeUpdated)
    } else if (!isLeavingSite) {
      await safeAlgoliaOp(syncMemeToAllIndices(memeUpdated))
    }

    void logAuditAction({
      action: 'status_change',
      actingAdminId: context.user.id,
      targetId: memeUpdated.id,
      targetType: 'meme',
      metadata: { title: meme.title, from: meme.status, to: data.status }
    })

    adminLogger.info(
      { memeId: memeUpdated.id, from: meme.status, to: data.status },
      'Meme status changed'
    )

    if (!isOffSite) {
      return throwMemeStillCached('Rejeter')
    }

    return { id: memeUpdated.id }
  })

export const deleteMeme = createServerFn({ method: 'POST' })
  .validator(z.string())
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId, context }) => {
    const meme = await db.orm.public.Meme.whereUnique({ id: memeId })
      .select('id', 'title', 'status', 'videoId')
      .include('video')
      .first()

    if (!meme) {
      adminLogger.warn({ memeId }, 'Meme not found for deletion')

      return throwMemeNotFound()
    }

    if (meme.status !== MemeStatus.PENDING) {
      const memeArchived = await writeMemeStatus(memeId, {
        status: MemeStatus.ARCHIVED,
        publishedAt: null
      })

      if (!memeArchived) {
        return throwMemeNotFound()
      }

      if (!(await takeMemeOffSite(memeArchived))) {
        void logAuditAction({
          action: 'status_change',
          actingAdminId: context.user.id,
          targetId: meme.id,
          targetType: 'meme',
          metadata: {
            title: meme.title,
            from: meme.status,
            to: MemeStatus.ARCHIVED
          }
        })

        return throwMemeStillCached('Supprimer')
      }
    }

    await db.transaction(async (transaction) => {
      await transaction.orm.public.Meme.where({ id: memeId }).deleteAndCount()
      await transaction.orm.public.Video.where({
        id: meme.videoId
      }).deleteAndCount()
    })

    const [, undeletedFiles] = await Promise.all([
      safeAlgoliaOp(deleteMemeFromAllIndices(meme.id)),
      deleteMemeFiles(meme.video.bunnyId)
    ])

    await Promise.all([invalidateAlgoliaCache(), invalidateCategoriesCache()])

    void logAuditAction({
      action: 'delete',
      actingAdminId: context.user.id,
      targetId: meme.id,
      targetType: 'meme',
      metadata: { title: meme.title }
    })

    adminLogger.info({ memeId: meme.id, undeletedFiles }, 'Meme deleted')

    return { id: meme.id, undeletedFiles }
  })

export type AdminMemeRecord = MemeRecord & {
  bookmarkCount: number
}

type AdminMemesSearch = AdminMemesFilters & {
  pageIndex: number
}

const searchReadyDrafts = async ({
  pageIndex,
  ...filters
}: AdminMemesSearch) => {
  const { contentLocale, query } = filters
  const drafts = db.orm.public.Meme.where(READY_MEME_DRAFT)
    .with(optionalFilters({ contentLocale }))
    .with((memes) => {
      return (
        query &&
        memes.where((meme) => {
          return meme.title.ilike(toContainsPattern(query))
        })
      )
    })
  const memes = await drafts
    .with(withRecord)
    .orderBy((meme) => {
      return meme.updatedAt.asc()
    })
    .offset(pageIndex * MEMES_PER_PAGE)
    .limit(MEMES_PER_PAGE)
    .all()
  const total = await countRows(drafts)

  return {
    hits: memes.map((meme) => {
      return buildMemeRecord(toMemeRecordRow(meme), baseLocale)
    }),
    page: pageIndex,
    totalPages: Math.ceil(total / MEMES_PER_PAGE)
  }
}

const searchIndexedMemes = ({ pageIndex, ...filters }: AdminMemesSearch) => {
  const filterParts = [
    filters.status === undefined ? undefined : `status:${filters.status}`,
    filters.contentLocale === undefined
      ? undefined
      : `contentLocale:${filters.contentLocale}`
  ].filter(Boolean)

  return searchAdminMemes({
    indexName: filters.query
      ? resolveAlgoliaIndexName(baseLocale)
      : resolveAlgoliaReplicaCreated(baseLocale),
    query: filters.query,
    page: pageIndex,
    hitsPerPage: MEMES_PER_PAGE,
    filters: filterParts.length > 0 ? filterParts.join(' AND ') : undefined
  })
}

export const listAdminMemes = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(ADMIN_MEMES_FILTERS_SCHEMA)
  .handler(async ({ data }) => {
    const search = {
      ...data,
      pageIndex: data.page === undefined ? 0 : data.page - 1
    }
    const { hits, page, totalPages } = data.ready
      ? await searchReadyDrafts(search)
      : await searchIndexedMemes(search)
    const memeIds = hits.map((hit) => {
      return hit.id
    })

    const bookmarkCounts = await db.orm.public.Bookmark.where((bookmark) => {
      return bookmark.memeId.in(memeIds)
    })
      .groupBy('memeId')
      .aggregate((aggregate) => {
        return { total: aggregate.count() }
      })

    const bookmarkCountByMemeId = new Map(
      bookmarkCounts.map((group) => {
        return [group.memeId, group.total] as const
      })
    )

    return {
      memes: hits.map((hit) => {
        return {
          ...hit,
          bookmarkCount: bookmarkCountByMemeId.get(hit.id) ?? 0
        } satisfies AdminMemeRecord
      }),
      query: data.query,
      page,
      totalPages
    }
  })
