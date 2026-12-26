import { createServerOnlyFn } from '@tanstack/react-start'
import { del, get, issueSignedToken, presignUrl } from '@vercel/blob'
import {
  MEME_FIRST_FRAME_FILE_NAME,
  MEME_STORED_FILE_CONTENT_TYPES,
  MEME_STORED_FILES,
  type MemeDerivedFormat,
  type MemeStoredFile
} from '~/constants/bunny'
import { AppError } from '~/constants/error'
import { HTTP_STATUS } from '~/constants/http'
import { MAX_SIZE_MEME_FILE_IN_BYTES } from '~/constants/meme'
import { FIVE_MINUTES_MS } from '~/constants/time'
import { buildWatermarkedFileName } from '~/constants/watermark'
import { serverEnv } from '~/env/server.server'
import { bunnyLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import {
  buildProxyResponse,
  fetchWithHeadersTimeout
} from '~/server/http/fetch.server'
import { throwWithStatus } from '~/server/http/http.server'
import {
  deleteVideo,
  fetchOriginalVideo
} from '~/server/platforms/bunny.server'

const STORAGE_TIMEOUT_MS = 15_000
const STORAGE_UPLOAD_TIMEOUT_MS = 120_000

export type MemeFile = 'stream' | MemeStoredFile

const MEME_FILES = [
  'stream',
  ...MEME_STORED_FILES
] as const satisfies readonly MemeFile[]

const buildMemeFileStorage = createServerOnlyFn(
  (bunnyId: string, file: MemeStoredFile) => {
    if (file === 'first-frame') {
      return {
        url: `${serverEnv.BUNNY_STORAGE_API_ORIGIN}/${serverEnv.BUNNY_IMAGES_STORAGE_ZONE_NAME}/${bunnyId}/${MEME_FIRST_FRAME_FILE_NAME}`,
        headers: new Headers({
          AccessKey: serverEnv.BUNNY_IMAGES_STORAGE_API_KEY
        })
      }
    }

    const fileName =
      file === 'mp4' ? buildWatermarkedFileName(bunnyId) : `${bunnyId}.${file}`

    return {
      url: `${serverEnv.BUNNY_STORAGE_API_ORIGIN}/${serverEnv.BUNNY_STORAGE_ZONE_NAME}/${fileName}`,
      headers: new Headers({ AccessKey: serverEnv.BUNNY_STORAGE_API_KEY })
    }
  }
)

const fetchMemeFile = async (bunnyId: string, format: MemeDerivedFormat) => {
  const { url, headers } = buildMemeFileStorage(bunnyId, format)
  const response = await fetchWithHeadersTimeout((signal) => {
    return fetch(url, {
      headers,
      signal
    })
  })

  if (!response.ok) {
    throw new Error(`Bunny Storage responded with status ${response.status}`)
  }

  return response
}

const buildMemeFileProxyResponse = (
  upstream: Response,
  format: MemeDerivedFormat
) => {
  return buildProxyResponse(upstream, {
    'Content-Type': MEME_STORED_FILE_CONTENT_TYPES[format],
    'Cache-Control': 'no-cache'
  })
}

const fetchOriginalForExport = async (bunnyId: string) => {
  const response = await fetchWithHeadersTimeout((signal) => {
    return fetchOriginalVideo(bunnyId, { signal })
  })

  if (!response.ok) {
    return throwWithStatus(
      HTTP_STATUS.BAD_GATEWAY,
      new Error(`Bunny CDN responded with status ${response.status}`)
    )
  }

  return response
}

const fetchVideoExport = async (bunnyId: string, isPremium: boolean) => {
  if (isPremium) {
    return fetchOriginalForExport(bunnyId)
  }

  try {
    return await fetchMemeFile(bunnyId, 'mp4')
  } catch (error) {
    captureWithFeature(error, 'watermark-missing')
    bunnyLogger.error(
      { bunnyId, error },
      'Watermarked MP4 missing: free export refused'
    )

    return throwWithStatus(
      HTTP_STATUS.BAD_GATEWAY,
      new Error('Watermarked MP4 missing', { cause: error })
    )
  }
}

type ServeMemeExportParams = {
  bunnyId: string
  format: MemeDerivedFormat
  isPremium: boolean
}

export const serveMemeExport = createServerOnlyFn(
  async ({ bunnyId, format, isPremium }: ServeMemeExportParams) => {
    if (format === 'mp4') {
      const response = await fetchVideoExport(bunnyId, isPremium)

      return buildMemeFileProxyResponse(response, format)
    }

    if (!isPremium) {
      return throwWithStatus(
        HTTP_STATUS.FORBIDDEN,
        new AppError('premium_required', { code: 'PREMIUM_REQUIRED' })
      )
    }

    const response = await fetchMemeFile(bunnyId, format)

    return buildMemeFileProxyResponse(response, format)
  }
)

export const uploadMemeFile = createServerOnlyFn(
  async (
    bunnyId: string,
    file: MemeStoredFile,
    fileBuffer: Buffer<ArrayBuffer>
  ) => {
    const { url, headers } = buildMemeFileStorage(bunnyId, file)
    headers.set('Content-Type', 'application/octet-stream')

    const response = await fetch(url, {
      method: 'PUT',
      headers,
      body: fileBuffer,
      signal: AbortSignal.timeout(STORAGE_UPLOAD_TIMEOUT_MS)
    })

    if (!response.ok) {
      throw new Error(
        `Bunny Storage upload failed with status ${response.status}`
      )
    }

    bunnyLogger.info(
      { bunnyId, file, sizeBytes: fileBuffer.length },
      'Meme file uploaded to Storage'
    )
  }
)

const buildMemeFileBlobPathname = (bunnyId: string, file: MemeStoredFile) => {
  return `meme-files/${bunnyId}/${file}`
}

export const presignMemeFileUpload = createServerOnlyFn(
  async (bunnyId: string, file: MemeStoredFile) => {
    const pathname = buildMemeFileBlobPathname(bunnyId, file)
    const allowedContentTypes = [MEME_STORED_FILE_CONTENT_TYPES[file]]
    const signedToken = await issueSignedToken({
      pathname,
      operations: ['put'],
      allowedContentTypes,
      maximumSizeInBytes: MAX_SIZE_MEME_FILE_IN_BYTES,
      validUntil: Date.now() + FIVE_MINUTES_MS
    })
    const { presignedUrl } = await presignUrl(signedToken, {
      operation: 'put',
      pathname,
      access: 'private',
      allowedContentTypes,
      maximumSizeInBytes: MAX_SIZE_MEME_FILE_IN_BYTES,
      allowOverwrite: true,
      addRandomSuffix: false
    })

    return presignedUrl
  }
)

export const moveMemeFileFromBlobToStorage = createServerOnlyFn(
  async (bunnyId: string, file: MemeStoredFile) => {
    const pathname = buildMemeFileBlobPathname(bunnyId, file)
    const result = await get(pathname, { access: 'private', useCache: false })

    if (result?.statusCode !== HTTP_STATUS.OK) {
      throw new Error(`Meme file ${pathname} is missing from Vercel Blob`)
    }

    const fileBuffer = Buffer.from(
      await new Response(result.stream).arrayBuffer()
    )

    await uploadMemeFile(bunnyId, file, fileBuffer)
    await del(pathname)
  }
)

export const checkMemeFileExists = createServerOnlyFn(
  async (bunnyId: string, file: MemeStoredFile) => {
    const { url, headers } = buildMemeFileStorage(bunnyId, file)
    headers.set('Range', 'bytes=0-0')

    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS)
    })

    if (response.status === HTTP_STATUS.NOT_FOUND) {
      return false
    }

    if (!response.ok) {
      throw new Error(
        `Bunny Storage exists check failed with status ${response.status}`
      )
    }

    return true
  }
)

export const findMissingMemeFiles = createServerOnlyFn(
  async (bunnyId: string) => {
    const presence = await Promise.all(
      MEME_STORED_FILES.map(async (file) => {
        return { file, exists: await checkMemeFileExists(bunnyId, file) }
      })
    )

    return presence.flatMap(({ file, exists }) => {
      return exists ? [] : [file]
    })
  }
)

const deleteMemeFile = async (bunnyId: string, file: MemeStoredFile) => {
  const { url, headers } = buildMemeFileStorage(bunnyId, file)
  const response = await fetch(url, {
    method: 'DELETE',
    headers,
    signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS)
  })

  if (!response.ok && response.status !== HTTP_STATUS.NOT_FOUND) {
    throw new Error(
      `Bunny Storage delete failed with status ${response.status}`
    )
  }

  bunnyLogger.info({ bunnyId, file }, 'Meme file deleted from Storage')
}

const deleteOrReportMemeFile = async (bunnyId: string, file: MemeFile) => {
  try {
    await (file === 'stream'
      ? deleteVideo(bunnyId)
      : deleteMemeFile(bunnyId, file))

    return null
  } catch (error) {
    captureWithFeature(error, 'bunny-cleanup')
    bunnyLogger.error({ error, bunnyId, file }, 'Failed to delete a Meme file')

    return file
  }
}

export const deleteMemeFiles = createServerOnlyFn(async (bunnyId: string) => {
  const undeletedFiles = await Promise.all(
    MEME_FILES.map((file) => {
      return deleteOrReportMemeFile(bunnyId, file)
    })
  )

  return undeletedFiles.filter((file) => {
    return file !== null
  })
})
