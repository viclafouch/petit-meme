import { MEME_STORED_FILE_CONTENT_TYPES } from '~/constants/bunny'
import { PERCENT_SCALE } from '~/constants/number'
import { WATERMARK_ASSET_PATH } from '~/constants/watermark'
import type { Meme } from '~/db/generated/prisma/client'
import { fetchThumbnailBytes } from '~/lib/first-frame'
import type {
  MemeFiles,
  MemeFilesRequest,
  MemeFilesResponse
} from '~/routes/admin/library/-lib/meme-files.worker'
import type { PublishStep } from '~/routes/admin/library/-lib/publish-run'
import {
  createMemeFileUploads,
  storeMemeFiles
} from '~/server/admin/meme/meme-file.functions'

export type GenerateMemeFilesHandlers = {
  onStep: (step: Exclude<PublishStep, 'saving'>) => void
  onProgress: (progress: number) => void
}

type UploadToBlobParams = {
  url: string
  contentType: string
  blob: Blob
}

const BLOB_UPLOAD_TIMEOUT_MS = 120_000

const fetchWatermarkAsset = async () => {
  const response = await fetch(WATERMARK_ASSET_PATH)

  if (!response.ok) {
    throw new Error(`Failed to fetch watermark asset (${response.status})`)
  }

  return response.blob()
}

const uploadToBlob = async ({ url, contentType, blob }: UploadToBlobParams) => {
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob,
    signal: AbortSignal.timeout(BLOB_UPLOAD_TIMEOUT_MS)
  })

  if (!response.ok) {
    throw new Error(`Vercel Blob upload failed (${response.status})`)
  }
}

const buildInWorker = (
  request: MemeFilesRequest,
  { onStep, onProgress }: GenerateMemeFilesHandlers
) => {
  const worker = new Worker(new URL('meme-files.worker.ts', import.meta.url), {
    type: 'module',
    name: 'meme-files'
  })

  return new Promise<MemeFiles>((resolve, reject) => {
    worker.addEventListener(
      'message',
      ({ data: response }: MessageEvent<MemeFilesResponse>) => {
        switch (response.type) {
          case 'step': {
            onStep(response.step)
            break
          }

          case 'progress': {
            onProgress(Math.round(response.progress * PERCENT_SCALE))
            break
          }

          case 'built': {
            resolve(response.files)
            break
          }

          case 'failed': {
            reject(new Error(response.message))
            break
          }
        }
      }
    )
    worker.addEventListener('error', (event) => {
      reject(new Error(event.message || 'The Meme files worker crashed'))
    })
    worker.postMessage(request, { transfer: [] })
  }).finally(() => {
    worker.terminate()
  })
}

type BuildMemeFilesParams = {
  bunnyId: string
  readOriginal: () => Promise<Blob>
  handlers: GenerateMemeFilesHandlers
}

export const buildMemeFiles = async ({
  bunnyId,
  readOriginal,
  handlers
}: BuildMemeFilesParams) => {
  const [video, watermark, thumbnailBytes] = await Promise.all([
    readOriginal(),
    fetchWatermarkAsset(),
    fetchThumbnailBytes(bunnyId)
  ])

  return buildInWorker({ video, watermark, thumbnailBytes }, handlers)
}

export const uploadMemeFiles = async (memeId: Meme['id'], files: MemeFiles) => {
  const { uploads } = await createMemeFileUploads({ data: memeId })

  await Promise.all(
    uploads.map(({ file, url }) => {
      return uploadToBlob({
        url,
        contentType: MEME_STORED_FILE_CONTENT_TYPES[file],
        blob: files[file]
      })
    })
  )

  await storeMemeFiles({ data: memeId })
}
