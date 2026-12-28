import type { z } from 'zod'
import { createServerOnlyFn } from '@tanstack/react-start'
import {
  CRAWLER_STREAM_EXPIRES_AT,
  ORIGINAL_ACCESS_HEADER,
  PLAYBACK_TOKEN_TTL_SECONDS
} from '~/constants/bunny'
import {
  BUNNY_CREATED_VIDEO_SCHEMA,
  BUNNY_LIBRARY_VIDEOS_PAGE_SCHEMA,
  BUNNY_SUCCESS_RESPONSE_SCHEMA,
  BUNNY_VIDEO_PLAY_DATA_SCHEMA
} from '~/constants/bunny-api'
import { FIVE_MINUTES_IN_SECONDS, MINUTE } from '~/constants/time'
import { serverEnv } from '~/env/server.server'
import { toUnixSeconds } from '~/helpers/date'
import { bunnyLogger } from '~/lib/logger'
import { fetchWithZod } from '~/server/http/fetch.server'
import {
  signVideoFileUrl,
  signVideoPlaybackUrl,
  toSharedExpiresAt
} from '~/server/platforms/bunny-token.server'

export const buildLibraryApiUrl = createServerOnlyFn(
  (pathname: `/${string}`) => {
    return `${serverEnv.BUNNY_STREAM_API_ORIGIN}/library/${serverEnv.BUNNY_LIBRARY_ID}${pathname}`
  }
)

export const getBunnyHeaders = createServerOnlyFn(() => {
  return new Headers({
    AccessKey: serverEnv.BUNNY_ACCESS_KEY,
    Accept: 'application/json',
    'Content-Type': 'application/json'
  })
})

type FetchSignedOriginalParams = {
  origin: string
  securityKey: string
  originalAccessKey: string
  videoId: string
  init?: RequestInit
}

export const fetchSignedOriginal = async ({
  origin,
  securityKey,
  originalAccessKey,
  videoId,
  init = {}
}: FetchSignedOriginalParams) => {
  const url = await signVideoFileUrl({
    origin,
    videoId,
    file: 'original',
    securityKey,
    expiresAt: toUnixSeconds(new Date()) + FIVE_MINUTES_IN_SECONDS
  })
  const headers = new Headers(init.headers)
  headers.set(ORIGINAL_ACCESS_HEADER, originalAccessKey)

  return fetch(url, { ...init, headers })
}

export const fetchOriginalVideo = createServerOnlyFn(
  (videoId: string, init: RequestInit = {}) => {
    return fetchSignedOriginal({
      origin: serverEnv.VITE_BUNNY_ORIGIN,
      securityKey: serverEnv.BUNNY_TOKEN_AUTH_KEY,
      originalAccessKey: serverEnv.BUNNY_ORIGINAL_ACCESS_KEY,
      videoId,
      init
    })
  }
)

const signVideoStreamUrl = (videoId: string, expiresAt: number) => {
  return signVideoPlaybackUrl({
    origin: serverEnv.VITE_BUNNY_ORIGIN,
    videoId,
    file: 'playlist.m3u8',
    securityKey: serverEnv.BUNNY_TOKEN_AUTH_KEY,
    expiresAt
  })
}

export const buildSignedStreamUrl = createServerOnlyFn((videoId: string) => {
  return signVideoStreamUrl(
    videoId,
    toSharedExpiresAt(toUnixSeconds(new Date()), PLAYBACK_TOKEN_TTL_SECONDS)
  )
})

export const buildCrawlerStreamUrl = createServerOnlyFn((videoId: string) => {
  return signVideoStreamUrl(videoId, CRAWLER_STREAM_EXPIRES_AT)
})

export const deleteVideo = createServerOnlyFn(async (videoId: string) => {
  const result = await fetchWithZod(
    BUNNY_SUCCESS_RESPONSE_SCHEMA,
    buildLibraryApiUrl(`/videos/${videoId}`),
    {
      method: 'DELETE',
      headers: getBunnyHeaders()
    }
  )

  bunnyLogger.info({ videoId }, 'Video deleted')

  return result
})

export const getVideoPlayData = createServerOnlyFn(async (videoId: string) => {
  return fetchWithZod(
    BUNNY_VIDEO_PLAY_DATA_SCHEMA,
    buildLibraryApiUrl(`/videos/${videoId}/play`),
    {
      method: 'GET',
      headers: getBunnyHeaders()
    }
  )
})

const LIBRARY_VIDEOS_PAGE_SIZE = 1000

type ToVideoDimensionsParams = {
  width: number
  height: number
}

export const toVideoDimensions = ({
  width,
  height
}: ToVideoDimensionsParams) => {
  return width > 0 && height > 0 ? { width, height } : null
}

type LibraryVideo = z.output<
  typeof BUNNY_LIBRARY_VIDEOS_PAGE_SCHEMA
>['items'][number]

const fetchLibraryVideosFrom = async (
  page: number
): Promise<LibraryVideo[]> => {
  const { totalItems, items } = await fetchWithZod(
    BUNNY_LIBRARY_VIDEOS_PAGE_SCHEMA,
    buildLibraryApiUrl(
      `/videos?page=${page}&itemsPerPage=${LIBRARY_VIDEOS_PAGE_SIZE}`
    ),
    { method: 'GET', headers: getBunnyHeaders() }
  )

  if (page * LIBRARY_VIDEOS_PAGE_SIZE >= totalItems) {
    return items
  }

  return [...items, ...(await fetchLibraryVideosFrom(page + 1))]
}

export const listLibraryVideos = createServerOnlyFn(() => {
  return fetchLibraryVideosFrom(1)
})

export const createVideo = createServerOnlyFn(async (title: string) => {
  const { guid: videoId } = await fetchWithZod(
    BUNNY_CREATED_VIDEO_SCHEMA,
    buildLibraryApiUrl('/videos'),
    {
      method: 'POST',
      headers: getBunnyHeaders(),
      body: JSON.stringify({ title })
    }
  )

  bunnyLogger.info({ videoId }, 'Video created')

  return { videoId }
})

const VIDEO_UPLOAD_TIMEOUT_MS = MINUTE

export const uploadVideo = createServerOnlyFn(
  async (videoId: string, video: Blob) => {
    const headers = getBunnyHeaders()
    headers.set('Content-Type', 'video/mp4')

    await fetchWithZod(
      BUNNY_SUCCESS_RESPONSE_SCHEMA,
      buildLibraryApiUrl(`/videos/${videoId}`),
      {
        method: 'PUT',
        headers,
        body: video,
        timeoutMs: VIDEO_UPLOAD_TIMEOUT_MS
      }
    )

    bunnyLogger.info({ videoId, sizeBytes: video.size }, 'Video uploaded')

    return {
      videoId
    }
  }
)
