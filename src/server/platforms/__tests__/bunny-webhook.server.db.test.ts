import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BUNNY_STATUS } from '~/constants/bunny'
import { HTTP_STATUS } from '~/constants/http'
import { cutDatabase, storeMeme } from '~/db/__tests__/rows.fakes'
import { db } from '~/db/client.server'
import { captureWithFeature } from '~/lib/sentry'
import { fillMemeDraft } from '~/server/admin/ai-assist/meme-fill.server'
import { syncMemeToAllIndices } from '~/server/meme/meme-index.server'
import type { invalidateAlgoliaCache } from '~/server/platforms/algolia-cache.server'
import { handleBunnyWebhook } from '~/server/platforms/bunny-webhook.server'

vi.mock(import('~/server/meme/meme-index.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    syncMemeToAllIndices: vi.fn<typeof syncMemeToAllIndices>()
  }
})

vi.mock(
  import('~/server/platforms/algolia-cache.server'),
  async (importOriginal) => {
    return {
      ...(await importOriginal()),
      invalidateAlgoliaCache: vi.fn<typeof invalidateAlgoliaCache>()
    }
  }
)

vi.mock(import('~/server/admin/ai-assist/meme-fill.server'), () => {
  return {
    fillMemeDraft: vi.fn<typeof fillMemeDraft>().mockResolvedValue()
  }
})

vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

const VIDEO_GUID = 'bunny-video-guid'
const MEME_ID = 'meme-id'
const VIDEO_LENGTH_SECONDS = 12
const VERTICAL_VIDEO_DIMENSIONS = { width: 1080, height: 1920 }
const LIBRARY_ID = 4242
const READ_ONLY_API_KEY = 'stream-read-only-key'
const SIGNATURE_HEX_LENGTH = 64

type PostWebhookParams = {
  status: number
  libraryId?: number
  signature?: string | null
}

const postWebhook = ({
  status,
  libraryId = LIBRARY_ID,
  signature
}: PostWebhookParams) => {
  const body = JSON.stringify({
    VideoLibraryId: libraryId,
    VideoGuid: VIDEO_GUID,
    Status: status
  })
  const headers = new Headers({
    'X-BunnyStream-Signature-Version': 'v1',
    'X-BunnyStream-Signature-Algorithm': 'hmac-sha256'
  })
  const resolvedSignature =
    signature === undefined
      ? createHmac('sha256', READ_ONLY_API_KEY).update(body).digest('hex')
      : signature

  if (resolvedSignature !== null) {
    headers.set('X-BunnyStream-Signature', resolvedSignature)
  }

  return handleBunnyWebhook(
    new Request('https://www.petit-meme.io/api/bunny', {
      method: 'POST',
      headers,
      body
    })
  )
}

const stubBunnyPlayData = (videoDimensions = VERTICAL_VIDEO_DIMENSIONS) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      return Response.json({
        video: { length: VIDEO_LENGTH_SECONDS, ...videoDimensions }
      })
    })
  )
}

const storeVideo = async (bunnyStatus: number) => {
  await storeMeme({
    id: MEME_ID,
    video: { bunnyId: VIDEO_GUID, duration: 0, bunnyStatus }
  })
}

const readStoredVideo = () => {
  return db.orm.public.Video.where({ bunnyId: VIDEO_GUID })
    .select('duration', 'width', 'height', 'bunnyStatus')
    .firstOrThrow()
}

const FINISHED_VIDEO = {
  duration: 0,
  width: null,
  height: null,
  bunnyStatus: BUNNY_STATUS.FINISHED
}

describe('handleBunnyWebhook', () => {
  beforeEach(() => {
    vi.stubEnv('BUNNY_ACCESS_KEY', 'stream-access-key')
    vi.stubEnv('BUNNY_READ_ONLY_API_KEY', READ_ONLY_API_KEY)
    vi.stubEnv('BUNNY_LIBRARY_ID', String(LIBRARY_ID))
    stubBunnyPlayData()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('should store the duration and the dimensions of the video from an older status', async () => {
    await storeVideo(BUNNY_STATUS.FINISHED)

    const response = await postWebhook({
      status: BUNNY_STATUS.RESOLUTION_FINISHED
    })

    expect(response.status).toBe(HTTP_STATUS.OK)
    expect(await readStoredVideo()).toStrictEqual({
      bunnyStatus: BUNNY_STATUS.RESOLUTION_FINISHED,
      duration: VIDEO_LENGTH_SECONDS,
      ...VERTICAL_VIDEO_DIMENSIONS
    })
    expect(syncMemeToAllIndices).toHaveBeenCalledTimes(1)
  })

  it('should leave the dimensions unknown while Bunny reports them as zero', async () => {
    stubBunnyPlayData({ width: 0, height: 0 })
    await storeVideo(BUNNY_STATUS.QUEUED)

    await postWebhook({ status: BUNNY_STATUS.PROCESSING })

    expect(await readStoredVideo()).toStrictEqual({
      bunnyStatus: BUNNY_STATUS.PROCESSING,
      duration: VIDEO_LENGTH_SECONDS,
      width: null,
      height: null
    })
  })

  it('should ignore a webhook that lost the race to a newer status', async () => {
    await storeVideo(BUNNY_STATUS.FINISHED)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        await db.orm.public.Video.where({
          bunnyId: VIDEO_GUID
        }).updateAndCount({ bunnyStatus: BUNNY_STATUS.VIDEO_DELETED })

        return Response.json({
          video: { length: VIDEO_LENGTH_SECONDS, ...VERTICAL_VIDEO_DIMENSIONS }
        })
      })
    )

    const response = await postWebhook({
      status: BUNNY_STATUS.RESOLUTION_FINISHED
    })

    expect(response.status).toBe(HTTP_STATUS.OK)
    expect(await readStoredVideo()).toStrictEqual({
      ...FINISHED_VIDEO,
      bunnyStatus: BUNNY_STATUS.VIDEO_DELETED
    })
    expect(syncMemeToAllIndices).not.toHaveBeenCalled()
    expect(captureWithFeature).not.toHaveBeenCalled()
  })

  it('should report an unexpected database error', async () => {
    cutDatabase()

    const response = await postWebhook({
      status: BUNNY_STATUS.RESOLUTION_FINISHED
    })

    expect(response.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR)
    expect(captureWithFeature).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a stale status', BUNNY_STATUS.FINISHED],
    ['a status without effect on playback', BUNNY_STATUS.CAPTIONS_GENERATED]
  ])('should ignore %s without updating', async (_case, status) => {
    await storeVideo(BUNNY_STATUS.FINISHED)

    const response = await postWebhook({ status })

    expect(response.status).toBe(HTTP_STATUS.OK)
    expect(fetch).not.toHaveBeenCalled()
    expect(await readStoredVideo()).toStrictEqual(FINISHED_VIDEO)
  })

  it('should record a video Bunny deleted without reading its play data', async () => {
    await storeVideo(BUNNY_STATUS.FINISHED)

    const response = await postWebhook({ status: BUNNY_STATUS.VIDEO_DELETED })

    expect(response.status).toBe(HTTP_STATUS.OK)
    expect(fetch).not.toHaveBeenCalled()
    expect(await readStoredVideo()).toStrictEqual({
      ...FINISHED_VIDEO,
      bunnyStatus: BUNNY_STATUS.VIDEO_DELETED
    })
  })

  it.each([
    ['without a signature', { signature: null }, HTTP_STATUS.UNAUTHORIZED],
    [
      'signed with another key',
      { signature: 'a'.repeat(SIGNATURE_HEX_LENGTH) },
      HTTP_STATUS.UNAUTHORIZED
    ],
    ['from another library', { libraryId: 1 }, HTTP_STATUS.FORBIDDEN]
  ])('should reject a webhook %s', async (_case, params, expectedStatus) => {
    await storeVideo(BUNNY_STATUS.FINISHED)

    const response = await postWebhook({
      status: BUNNY_STATUS.RESOLUTION_FINISHED,
      ...params
    })

    expect(response.status).toBe(expectedStatus)
    expect(await readStoredVideo()).toStrictEqual(FINISHED_VIDEO)
  })

  it.each([BUNNY_STATUS.FINISHED, BUNNY_STATUS.RESOLUTION_FINISHED])(
    'should start the draft fill of the Meme when Bunny reports status %i',
    async (status) => {
      await storeVideo(BUNNY_STATUS.ENCODING)

      await postWebhook({ status })

      expect(fillMemeDraft).toHaveBeenCalledExactlyOnceWith(MEME_ID)
    }
  )

  it('should not start the draft fill before Bunny finishes the video', async () => {
    await storeVideo(BUNNY_STATUS.QUEUED)

    await postWebhook({ status: BUNNY_STATUS.ENCODING })

    expect(fillMemeDraft).not.toHaveBeenCalled()
  })
})
