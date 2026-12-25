import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import type { MemeFullData } from '~/constants/meme'
import { DAY, SECOND, TEN_MINUTES_MS } from '~/constants/time'
import { captureWithFeature } from '~/lib/sentry'
import { buildFakeMeme } from '~/server/meme/__tests__/meme.fakes'
import {
  readMeme,
  refreshMemeInBackground,
  refreshMemes,
  withdrawMeme
} from '~/server/meme/cached-meme.server'
import { findMemePageData } from '~/server/meme/meme-page.server'
import { createFakeRuntimeCache } from '~/server/platforms/__tests__/runtime-cache.fakes'
import { respondToOembedRequest } from '~/server/seo/oembed.server'

const { cache, reset, switchTo, landHeldWrites } = createFakeRuntimeCache()

vi.mock(
  import('~/server/meme/library-cache.server'),
  async (importOriginal) => {
    return {
      ...(await importOriginal()),
      getLibraryCache: () => {
        return cache
      }
    }
  }
)
vi.mock(import('~/server/meme/meme-page.server'), () => {
  return { findMemePageData: vi.fn<typeof findMemePageData>() }
})
vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

const MEME_ID = 'meme-id'
const ID_MAX_LENGTH = 64
const OVERLONG_ID = 'a'.repeat(ID_MAX_LENGTH + 1)
const PUBLISHED_MEME = buildFakeMeme({ id: MEME_ID })
const ARCHIVED_MEME = buildFakeMeme({ id: MEME_ID, status: 'ARCHIVED' })

const MEME_PAGE_URL_BY_LOCALE = {
  fr: `https://www.petit-meme.io/memes/${MEME_ID}`,
  en: `https://www.petit-meme.io/en/memes/${MEME_ID}`
} as const

const storeInDatabase = (meme: MemeFullData | null) => {
  vi.mocked(findMemePageData).mockResolvedValue(meme)
}

const requestOembedStatus = async (locale: 'fr' | 'en') => {
  const url = new URL('https://www.petit-meme.io/api/oembed')
  url.searchParams.set('url', MEME_PAGE_URL_BY_LOCALE[locale])

  const response = await respondToOembedRequest(url)

  return response.status
}

const withdrawThroughRetries = async () => {
  const withdrawal = withdrawMeme(MEME_ID)
  await vi.runAllTimersAsync()

  return withdrawal
}

describe('the cached Meme', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    storeInDatabase(PUBLISHED_MEME)
  })

  afterEach(() => {
    reset()
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it('should read the database once, and answer the same Meme from the cache', async () => {
    const fresh = await readMeme(MEME_ID)
    const cached = await readMeme(MEME_ID)

    expect(cached).toStrictEqual(PUBLISHED_MEME)
    expect(JSON.stringify(cached)).toBe(JSON.stringify(fresh))
    expect(findMemePageData).toHaveBeenCalledTimes(1)
  })

  it.each(['PENDING', 'ARCHIVED', 'REJECTED'] as const)(
    'should read a %s Meme from the database every time',
    async (status) => {
      storeInDatabase({ ...PUBLISHED_MEME, status })

      await readMeme(MEME_ID)
      await readMeme(MEME_ID)

      expect(findMemePageData).toHaveBeenCalledTimes(2)
    }
  )

  it('should remember an unknown id for ten minutes only', async () => {
    storeInDatabase(null)
    await readMeme(MEME_ID)
    await readMeme(MEME_ID)

    expect(findMemePageData).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(TEN_MINUTES_MS + SECOND)
    await readMeme(MEME_ID)

    expect(findMemePageData).toHaveBeenCalledTimes(2)
  })

  it.each(['', 'wp-login.php', '../admin', OVERLONG_ID])(
    'should answer "%s" without the database nor the cache',
    async (memeId) => {
      const get = vi.spyOn(cache, 'get')

      expect(await readMeme(memeId)).toBeNull()
      expect(findMemePageData).not.toHaveBeenCalled()
      expect(get).not.toHaveBeenCalled()
    }
  )

  it('should load a Meme cached in another shape again', async () => {
    await cache.set(`meme-${MEME_ID}`, { meme: { id: MEME_ID } }, {})

    expect(await readMeme(MEME_ID)).toStrictEqual(PUBLISHED_MEME)
  })

  it('should outlive a nightly sync that failed', async () => {
    await refreshMemes([MEME_ID])
    vi.clearAllMocks()

    vi.advanceTimersByTime(2 * DAY - SECOND)
    await readMeme(MEME_ID)

    expect(findMemePageData).not.toHaveBeenCalled()
  })

  it('should show a Meme published after its id was not found', async () => {
    storeInDatabase(null)
    await readMeme(MEME_ID)
    storeInDatabase(PUBLISHED_MEME)

    refreshMemeInBackground(MEME_ID)
    await vi.runAllTimersAsync()

    expect(await readMeme(MEME_ID)).toStrictEqual(PUBLISHED_MEME)
  })

  it('should serve an edit from the cache, without another read of the database', async () => {
    await readMeme(MEME_ID)
    const edited = { ...PUBLISHED_MEME, title: 'Nouveau titre' }
    storeInDatabase(edited)

    refreshMemeInBackground(MEME_ID)
    await vi.runAllTimersAsync()
    vi.clearAllMocks()

    expect(await readMeme(MEME_ID)).toStrictEqual(edited)
    expect(findMemePageData).not.toHaveBeenCalled()
  })

  it('should report an edit the cache could not take', async () => {
    await readMeme(MEME_ID)
    switchTo('failing-writes')

    refreshMemeInBackground(MEME_ID)
    await vi.runAllTimersAsync()

    expect(captureWithFeature).toHaveBeenCalledTimes(1)
  })
})

describe('an archived Meme', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    storeInDatabase(PUBLISHED_MEME)
  })

  afterEach(() => {
    reset()
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it.each(['fr', 'en'] as const)(
    'should answer 404 as soon as it is withdrawn, in %s',
    async (locale) => {
      expect(await requestOembedStatus(locale)).toBe(HTTP_STATUS.OK)

      storeInDatabase(ARCHIVED_MEME)

      const withdrawal = withdrawMeme(MEME_ID)
      await vi.advanceTimersByTimeAsync(0)

      expect(await requestOembedStatus(locale)).toBe(HTTP_STATUS.NOT_FOUND)

      await vi.runAllTimersAsync()

      expect(await withdrawal).toBe(true)
      expect(await requestOembedStatus(locale)).toBe(HTTP_STATUS.NOT_FOUND)
    }
  )

  it.each(['fr', 'en'] as const)(
    'should tell the Creator when the cache keeps the old page, and answer 404 after a new try, in %s',
    async (locale) => {
      await requestOembedStatus(locale)
      storeInDatabase(ARCHIVED_MEME)
      switchTo('failing-writes')

      expect(await withdrawThroughRetries()).toBe(false)

      switchTo('working')

      expect(await withdrawThroughRetries()).toBe(true)
      expect(await requestOembedStatus(locale)).toBe(HTTP_STATUS.NOT_FOUND)
    }
  )

  it('should leave the cache at the next nightly sync when its withdrawal failed', async () => {
    await readMeme(MEME_ID)
    storeInDatabase(ARCHIVED_MEME)
    switchTo('failing-writes')

    expect(await withdrawThroughRetries()).toBe(false)

    switchTo('working')

    expect(await readMeme(MEME_ID)).toStrictEqual(PUBLISHED_MEME)

    await refreshMemes([MEME_ID])

    expect(await readMeme(MEME_ID)).toStrictEqual(ARCHIVED_MEME)
  })

  it('should not take a cache that answers nothing for an expired one', async () => {
    await readMeme(MEME_ID)
    storeInDatabase(ARCHIVED_MEME)
    switchTo('down')

    expect(await withdrawThroughRetries()).toBe(false)
  })

  it.each(['fr', 'en'] as const)(
    'should answer 404 when a reader stores the old page after the first expiry, in %s',
    async (locale) => {
      switchTo('holding-writes')
      await requestOembedStatus(locale)
      switchTo('working')
      storeInDatabase(ARCHIVED_MEME)

      const withdrawal = withdrawMeme(MEME_ID)
      await vi.advanceTimersByTimeAsync(2 * SECOND)
      await landHeldWrites()
      await vi.runAllTimersAsync()

      expect(await withdrawal).toBe(true)
      expect(await requestOembedStatus(locale)).toBe(HTTP_STATUS.NOT_FOUND)
    }
  )

  it('should not store a page that took longer to load than the withdrawal waits', async () => {
    vi.mocked(findMemePageData).mockImplementationOnce(async () => {
      vi.advanceTimersByTime(2 * SECOND + 1)

      return PUBLISHED_MEME
    })
    await readMeme(MEME_ID)
    storeInDatabase(ARCHIVED_MEME)

    expect(await readMeme(MEME_ID)).toStrictEqual(ARCHIVED_MEME)
  })
})
