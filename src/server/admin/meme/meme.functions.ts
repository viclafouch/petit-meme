import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { HTTP_STATUS } from '~/constants/http'
import {
  MEME_ALGOLIA_INCLUDE,
  MEME_BUNNY_ID_SELECT,
  MEME_FULL_INCLUDE
} from '~/constants/meme'
import {
  MEME_FORM_SCHEMA,
  PUBLISHABLE_MEME_FORM_SCHEMA
} from '~/constants/meme-form'
import { prismaClient } from '~/db/client.server'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { matchIsPrismaError } from '~/db/prisma-error.server'
import { REQUIRED_TRANSLATION_LOCALES } from '~/helpers/i18n-content'
import { normalizeKeywords } from '~/helpers/keywords'
import { adminLogger } from '~/lib/logger'
import { logAuditAction } from '~/server/admin/audit/audit.server'
import {
  buildTranslationUpserts,
  computeCategoryDiff,
  resolveSourceTranslation
} from '~/server/admin/meme/meme-edit.server'
import {
  ensureMemeIsPublishable,
  putMemeOnSite,
  resolveGoLiveViewCount,
  takeMemeOffSite
} from '~/server/admin/meme/meme-publication.server'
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
import { deleteMemeFiles } from '~/server/meme/meme-file.server'
import {
  deleteMemeFromAllIndices,
  syncMemeToAllIndices
} from '~/server/meme/meme-index-sync.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { safeAlgoliaOp } from '~/server/platforms/algolia.server'

export const getAdminMeme = createServerFn({ method: 'GET' })
  .validator(z.string())
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId }) => {
    const meme = await prismaClient.meme.findUnique({
      where: { id: memeId },
      include: MEME_FULL_INCLUDE
    })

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
    const video = await prismaClient.video.findUnique({
      where: { id: videoId },
      select: { bunnyStatus: true }
    })

    if (!video) {
      throw notFound()
    }

    return { status: video.bunnyStatus }
  })

export const updateMeme = createServerFn({ method: 'POST' })
  .validator((data) => {
    return MEME_FORM_SCHEMA.extend({ id: z.string() }).parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: values, context }) => {
    const meme = await prismaClient.meme.findUnique({
      where: {
        id: values.id
      },
      select: {
        status: true,
        categories: { select: { categoryId: true } }
      }
    })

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
    const { toAdd, toRemove } = computeCategoryDiff(
      currentCategoryIds,
      values.categoryIds
    )

    const sourceTranslation = resolveSourceTranslation(
      values.contentLocale,
      values.translations
    )
    const requiredLocales = REQUIRED_TRANSLATION_LOCALES[values.contentLocale]

    const memeUpdated = await prismaClient.meme
      .update({
        where: {
          id: values.id
        },
        data: {
          contentLocale: values.contentLocale,
          title: sourceTranslation.title,
          description: sourceTranslation.description,
          categories: {
            deleteMany:
              toRemove.length > 0
                ? { categoryId: { in: toRemove } }
                : undefined,
            create: toAdd.map((categoryId) => {
              return {
                category: {
                  connect: { id: categoryId }
                }
              }
            })
          },
          keywords: normalizeKeywords(sourceTranslation.keywords),
          tweetUrl: values.tweetUrl ?? null,
          translations: {
            upsert: buildTranslationUpserts({
              memeId: values.id,
              contentLocale: values.contentLocale,
              translations: values.translations
            }),
            deleteMany: {
              locale: { notIn: [...requiredLocales] }
            }
          }
        },
        include: MEME_ALGOLIA_INCLUDE
      })
      .catch((error: unknown) => {
        if (matchIsPrismaError(error, 'UNIQUE_CONSTRAINT_FAILED')) {
          return throwWithStatus(
            HTTP_STATUS.CONFLICT,
            new Error('Ce tweet appartient déjà à un autre Meme', {
              cause: error
            })
          )
        }

        throw error
      })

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
      metadata: { title: sourceTranslation.title }
    })

    adminLogger.info({ memeId: memeUpdated.id }, 'Meme edited')

    return { id: memeUpdated.id }
  })

export const updateMemeStatus = createServerFn({ method: 'POST' })
  .validator((data) => {
    return z.object({ id: z.string(), status: z.enum(MemeStatus) }).parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data, context }) => {
    const meme = await prismaClient.meme.findUnique({
      where: { id: data.id },
      select: {
        status: true,
        title: true,
        viewCount: true,
        contentLocale: true,
        translations: { select: { locale: true, title: true } },
        ...MEME_BUNNY_ID_SELECT
      }
    })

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

    const memeUpdated = await prismaClient.meme.update({
      where: { id: data.id },
      data: {
        status: data.status,
        publishedAt: isGoingLive ? new Date() : null,
        viewCount: isGoingLive
          ? resolveGoLiveViewCount(meme.viewCount)
          : meme.viewCount
      },
      include: MEME_ALGOLIA_INCLUDE
    })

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
    const meme = await prismaClient.meme.findUnique({
      where: { id: memeId },
      select: {
        id: true,
        title: true,
        status: true,
        videoId: true,
        ...MEME_BUNNY_ID_SELECT
      }
    })

    if (!meme) {
      adminLogger.warn({ memeId }, 'Meme not found for deletion')

      return throwMemeNotFound()
    }

    if (meme.status !== MemeStatus.PENDING) {
      const memeArchived = await prismaClient.meme.update({
        where: { id: memeId },
        data: { status: MemeStatus.ARCHIVED, publishedAt: null },
        include: MEME_ALGOLIA_INCLUDE
      })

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

    await prismaClient.$transaction([
      prismaClient.meme.delete({ where: { id: memeId } }),
      prismaClient.video.delete({ where: { id: meme.videoId } })
    ])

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
