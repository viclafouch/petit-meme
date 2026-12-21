import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Download } from '@playwright/test'
import { ORIGINAL_ACCESS_HEADER } from '~/constants/bunny'
import { FIVE_MINUTES_IN_SECONDS, SECOND } from '~/constants/time'
import { signVideoFileUrl } from '~/server/platforms/bunny-token.server'
import {
  E2E_BUNNY_ORIGIN,
  E2E_ENV,
  E2E_BUNNY_ORIGINAL_ACCESS_KEY,
  E2E_BUNNY_TOKEN_AUTH_KEY,
  E2E_VIDEO_BUNNY_ID
} from './env'

const ORIGINAL_FETCH_GIVE_UP_MS = 15_000

const hashBytes = (bytes: Uint8Array) => {
  return createHash('sha256').update(bytes).digest('hex')
}

const fetchOriginalVideoDigest = async () => {
  const url = await signVideoFileUrl({
    origin: E2E_BUNNY_ORIGIN,
    videoId: E2E_VIDEO_BUNNY_ID,
    file: 'original',
    securityKey: E2E_BUNNY_TOKEN_AUTH_KEY,
    expiresAt: Math.floor(Date.now() / SECOND) + FIVE_MINUTES_IN_SECONDS
  })
  const response = await fetch(url, {
    headers: { [ORIGINAL_ACCESS_HEADER]: E2E_BUNNY_ORIGINAL_ACCESS_KEY },
    signal: AbortSignal.timeout(ORIGINAL_FETCH_GIVE_UP_MS)
  })

  if (!response.ok) {
    throw new Error(`The original video answered ${response.status}`)
  }

  return hashBytes(new Uint8Array(await response.arrayBuffer()))
}

let originalVideoDigestPromise: Promise<string> | null = null

export const readOriginalVideoDigest = () => {
  originalVideoDigestPromise ??= fetchOriginalVideoDigest()

  return originalVideoDigestPromise
}

export const readDownloadedFile = async (download: Download) => {
  const bytes = await readFile(await download.path())

  return {
    extension: path.extname(download.suggestedFilename()),
    sha256: hashBytes(bytes),
    isEmpty: bytes.length === 0
  }
}

const buildWatermarkedVideoUrl = (bunnyId: string) => {
  return `${E2E_ENV.BUNNY_STORAGE_API_ORIGIN}/${E2E_ENV.BUNNY_STORAGE_ZONE_NAME}/${bunnyId}.mp4`
}

const STORAGE_HEADERS = { AccessKey: E2E_ENV.BUNNY_STORAGE_API_KEY }

export const copyWatermarkedVideoTo = async (bunnyIds: string[]) => {
  const response = await fetch(buildWatermarkedVideoUrl(E2E_VIDEO_BUNNY_ID), {
    headers: STORAGE_HEADERS
  })

  if (!response.ok) {
    throw new Error(`The watermarked video answered ${response.status}`)
  }

  const bytes = await response.arrayBuffer()

  await Promise.all(
    bunnyIds.map(async (bunnyId) => {
      const upload = await fetch(buildWatermarkedVideoUrl(bunnyId), {
        method: 'PUT',
        headers: STORAGE_HEADERS,
        body: bytes
      })

      if (!upload.ok) {
        throw new Error(`Storing ${bunnyId}.mp4 answered ${upload.status}`)
      }
    })
  )
}
