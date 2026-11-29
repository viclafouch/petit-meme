import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { MEME_STORED_FILES } from '~/constants/bunny'
import { adminLogger } from '~/lib/logger'
import { logAuditAction } from '~/server/admin/audit/audit.server'
import { findMemeBunnyId } from '~/server/admin/meme/meme.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import {
  buildProxyResponse,
  fetchWithHeadersTimeout
} from '~/server/http/fetch.server'
import {
  findMissingMemeFiles,
  moveMemeFileFromBlobToStorage,
  presignMemeFileUpload
} from '~/server/meme/meme-file.server'
import { fetchOriginalVideo } from '~/server/platforms/bunny.server'

export const getMissingMemeFiles = createServerFn({ method: 'GET' })
  .validator((data) => {
    return z.string().parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId }) => {
    const bunnyId = await findMemeBunnyId(memeId)
    const missingFiles = await findMissingMemeFiles(bunnyId)

    return { missingFiles }
  })

export const createMemeFileUploads = createServerFn({ method: 'POST' })
  .validator((data) => {
    return z.string().parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId }) => {
    const bunnyId = await findMemeBunnyId(memeId)
    const uploads = await Promise.all(
      MEME_STORED_FILES.map(async (file) => {
        return { file, url: await presignMemeFileUpload(bunnyId, file) }
      })
    )

    return { uploads }
  })

export const storeMemeFiles = createServerFn({ method: 'POST' })
  .validator((data) => {
    return z.string().parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId, context }) => {
    const bunnyId = await findMemeBunnyId(memeId)

    await Promise.all(
      MEME_STORED_FILES.map((file) => {
        return moveMemeFileFromBlobToStorage(bunnyId, file)
      })
    )

    void logAuditAction({
      action: 'watermark_upload',
      actingAdminId: context.user.id,
      targetId: memeId,
      targetType: 'meme'
    })

    adminLogger.info({ memeId, bunnyId }, 'Meme files stored via admin')

    return { success: true as const }
  })

export const getAdminMemeOriginal = createServerFn({ method: 'GET' })
  .validator((data) => {
    return z.string().parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId }) => {
    const bunnyId = await findMemeBunnyId(memeId)
    const response = await fetchWithHeadersTimeout((signal) => {
      return fetchOriginalVideo(bunnyId, { signal })
    })

    if (!response.ok) {
      throw new Error(`Bunny CDN responded with status ${response.status}`)
    }

    return buildProxyResponse(response, {
      'Content-Type': response.headers.get('Content-Type') ?? 'video/mp4'
    })
  })
