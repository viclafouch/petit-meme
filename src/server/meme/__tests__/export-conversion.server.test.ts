import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getRequest } from '@tanstack/react-start/server'
import { waitUntil } from '@vercel/functions'
import { findCachedSession } from '~/server/auth/auth.server'
import { recordExportConversion } from '~/server/meme/export-conversion.server'
import {
  getAlgoliaInsightsClient,
  readConsentedAlgoliaUserToken
} from '~/server/platforms/algolia.server'

const pushEvents = vi.fn<
  ReturnType<typeof getAlgoliaInsightsClient>['pushEvents']
>(async () => {
  return { status: 200, message: 'OK' }
})

vi.mock(import('@tanstack/react-start/server'), async (importOriginal) => {
  return { ...(await importOriginal()), getRequest: vi.fn() }
})
vi.mock(import('@vercel/functions'), async (importOriginal) => {
  return { ...(await importOriginal()), waitUntil: vi.fn() }
})
vi.mock(import('~/server/auth/auth.server'), () => {
  return { findCachedSession: vi.fn() }
})
vi.mock(import('~/server/platforms/algolia.server'), () => {
  return {
    getAlgoliaInsightsClient: vi.fn(),
    readConsentedAlgoliaUserToken: vi.fn(),
    resolveAlgoliaIndexName: (locale) => {
      return `memes_${locale}`
    },
    safeAlgoliaOp: (promise) => {
      return promise
    }
  }
})

const settleBackgroundWork = async () => {
  await Promise.all(
    vi.mocked(waitUntil).mock.calls.map(([promise]) => {
      return promise
    })
  )
}

describe('recordExportConversion', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getRequest).mockReturnValue(
      new Request('https://petit-meme.test/_serverFn/abc')
    )
    vi.mocked(findCachedSession).mockResolvedValue(null)
    vi.mocked(getAlgoliaInsightsClient, { partial: true }).mockReturnValue({
      pushEvents
    })
    vi.mocked(readConsentedAlgoliaUserToken).mockReturnValue('visitor-token')
  })

  it('should send one conversion named after the file, with the search it came from', async () => {
    recordExportConversion({
      memeId: 'meme-1',
      deliveredMode: 'download',
      format: 'mp3',
      queryID: 'query-1'
    })
    await settleBackgroundWork()

    expect(pushEvents).toHaveBeenCalledExactlyOnceWith({
      events: [
        {
          eventType: 'conversion',
          eventName: 'Meme MP3 Downloaded',
          index: 'memes_fr',
          objectIDs: ['meme-1'],
          userToken: 'visitor-token',
          queryID: 'query-1'
        }
      ]
    })
  })

  it('should send nothing without the consent to analytics', () => {
    vi.mocked(readConsentedAlgoliaUserToken).mockReset()

    recordExportConversion({
      memeId: 'meme-1',
      deliveredMode: 'download',
      format: 'mp4'
    })

    expect(waitUntil).not.toHaveBeenCalled()
    expect(pushEvents).not.toHaveBeenCalled()
  })
})
