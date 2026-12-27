import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { HTTP_STATUS } from '~/constants/http'
import {
  MEME_FORM_SCHEMA,
  PUBLISHABLE_MEME_FORM_SCHEMA
} from '~/constants/meme-form'
import { db } from '~/db/client.server'
import { matchIsUniqueViolation } from '~/db/database-error.server'
import { MemeStatus } from '~/db/enums'
import { adminLogger } from '~/lib/logger'
import { logAuditAction } from '~/server/admin/audit/audit.server'
import { writeMemeForm } from '~/server/admin/meme/meme-edit.server'
import {
  ensureMemeIsPublishable,
  putMemeOnSite,
  resolveGoLiveViewCount,
  takeMemeOffSite,
  writeMemeStatus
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
import { findMemePageData } from '~/server/meme/meme-page.server'
import { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { safeAlgoliaOp } from '~/server/platforms/algolia.server'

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
  .validator(z.number())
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

export const updateMeme = createServerFn({ method: 'POST' })
  .validator(MEME_FORM_SCHEMA.extend({ id: z.string() }))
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

    if (isPublished && !PUBLISHABLE_MEME_FORM_SCHEMA.validate(values)) {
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

    logAuditAction({
      action: 'edit',
      actingAdminId: context.user.id,
      targetId: memeUpdated.id,
      targetType: 'meme',
      metadata: { title: memeUpdated.title }
    })

    adminLogger.info({ memeId: memeUpdated.id }, 'Meme edited')

    return { id: memeUpdated.id }
  })

export const updateMemeStatus = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string(), status: z.enum(MemeStatus) }))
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

    logAuditAction({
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
        logAuditAction({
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

    logAuditAction({
      action: 'delete',
      actingAdminId: context.user.id,
      targetId: meme.id,
      targetType: 'meme',
      metadata: { title: meme.title }
    })

    adminLogger.info({ memeId: meme.id, undeletedFiles }, 'Meme deleted')

    return { id: meme.id, undeletedFiles }
  })
