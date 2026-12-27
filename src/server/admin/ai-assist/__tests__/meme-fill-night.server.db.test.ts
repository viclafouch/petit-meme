import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BUNNY_STATUS } from '~/constants/bunny'
import { HTTP_STATUS } from '~/constants/http'
import { SECOND } from '~/constants/time'
import { MemeFillStatus, MemeStatus } from '~/db/enums'
import { captureWithFeature } from '~/lib/sentry'
import {
  DRAFT,
  readFill,
  resetFillTest,
  startFillTest,
  storeCategories,
  storeUnfilledMeme,
  stubBunnyAndGemini
} from '~/server/admin/ai-assist/__tests__/meme-fill.fakes'
import { runMemeFillNight } from '~/server/admin/ai-assist/meme-fill-night.server'
import { syncMemeToAllIndices } from '~/server/meme/meme-index-sync.server'
import { sendEmail } from '~/server/platforms/resend.server'

vi.mock(
  import('~/server/meme/meme-index-sync.server'),
  async (importOriginal) => {
    return {
      ...(await importOriginal()),
      syncMemeToAllIndices: vi.fn<typeof syncMemeToAllIndices>()
    }
  }
)

vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

vi.mock(import('~/server/platforms/resend.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    sendEmail: vi.fn<typeof sendEmail>().mockResolvedValue(true)
  }
})

const STARTED_AT = new Date('2026-11-11T03:02:00Z')
const STALE_RUN_STARTED_AT = new Date('2026-11-11T02:48:39Z')
const LIVE_RUN_STARTED_AT = new Date('2026-11-11T02:48:41Z')

const storeReadyDraft = async () => {
  await storeUnfilledMeme({
    id: 'meme-ready',
    title: 'Un chat qui rigole',
    fillStatus: MemeFillStatus.FILLED,
    fillDoubt: 'Source ?'
  })
}

const READY_DRAFT = {
  id: 'meme-ready',
  title: 'Un chat qui rigole',
  doubt: 'Source ?'
}

describe('runMemeFillNight', () => {
  beforeEach(async () => {
    startFillTest(STARTED_AT)
    await storeCategories()
  })

  afterEach(() => {
    resetFillTest()
  })

  it('should fill the unfilled drafts one after the other, oldest first, then email the drafts ready to review', async () => {
    const claimedStatuses: MemeFillStatus[][] = []
    stubBunnyAndGemini({
      onDraftGeneration: async () => {
        const fills = [await readFill('meme-a'), await readFill('meme-b')]
        claimedStatuses.push(
          fills.map(({ fillStatus }) => {
            return fillStatus
          })
        )
        vi.setSystemTime(Date.now() + SECOND)
      }
    })
    await storeUnfilledMeme({
      id: 'meme-b',
      fillStatus: MemeFillStatus.FAILED,
      fillAttempts: 1,
      createdAt: new Date('2026-11-10T00:00:00Z')
    })
    await storeUnfilledMeme({
      id: 'meme-a',
      createdAt: new Date('2026-11-09T00:00:00Z')
    })
    await storeReadyDraft()

    const night = await runMemeFillNight(STARTED_AT)

    expect(claimedStatuses).toStrictEqual([
      [MemeFillStatus.RUNNING, MemeFillStatus.FAILED],
      [MemeFillStatus.FILLED, MemeFillStatus.RUNNING]
    ])
    expect(syncMemeToAllIndices).toHaveBeenCalledTimes(2)
    expect(night).toStrictEqual({
      isSent: true,
      digest: {
        readyDrafts: [
          READY_DRAFT,
          { id: 'meme-a', title: DRAFT.title, doubt: '' },
          { id: 'meme-b', title: DRAFT.title, doubt: '' }
        ],
        failures: []
      }
    })
    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        idempotencyKey: 'meme-fill-digest/2026-11-11T00:00:00.000Z'
      })
    )
  })

  it.each([
    ['published', { status: MemeStatus.PUBLISHED }],
    ['named by the Creator', { title: 'Un chat qui rigole' }],
    [
      'failed three times',
      { fillStatus: MemeFillStatus.FAILED, fillAttempts: 3 }
    ],
    [
      'running right now',
      { fillStatus: MemeFillStatus.RUNNING, updatedAt: LIVE_RUN_STARTED_AT }
    ],
    [
      'whose video is not ready',
      { video: { bunnyId: 'encoding', bunnyStatus: BUNNY_STATUS.ENCODING } }
    ]
  ])('should leave alone a Meme %s', async (_case, meme) => {
    const fetchMock = stubBunnyAndGemini()
    await storeUnfilledMeme(meme)

    const night = await runMemeFillNight(STARTED_AT)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(night.isSent).toBe(false)
  })

  it('should list a failed retry with its reason and its attempt count, and report it once', async () => {
    stubBunnyAndGemini({ originalStatus: HTTP_STATUS.NOT_FOUND })
    await storeUnfilledMeme({
      id: 'meme-a',
      fillStatus: MemeFillStatus.FAILED,
      fillAttempts: 2
    })

    const night = await runMemeFillNight(STARTED_AT)

    expect(night).toStrictEqual({
      isSent: true,
      digest: {
        readyDrafts: [],
        failures: [
          {
            memeId: 'meme-a',
            attempts: 3,
            reason: 'Bunny has no original for the finished video of meme-a'
          }
        ]
      }
    })
    expect(captureWithFeature).toHaveBeenCalledTimes(1)
  })

  it('should send no email when the digest has nothing to list', async () => {
    stubBunnyAndGemini()

    const night = await runMemeFillNight(STARTED_AT)

    expect(night).toStrictEqual({
      isSent: false,
      digest: { readyDrafts: [], failures: [] }
    })
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('should leave the rest of the queue to the next night once the function runs out of time', async () => {
    stubBunnyAndGemini({
      onDraftGeneration: () => {
        vi.setSystemTime(new Date('2026-11-11T03:12:00Z'))
      }
    })
    await storeUnfilledMeme({
      id: 'meme-a',
      createdAt: new Date('2026-11-09T00:00:00Z')
    })
    await storeUnfilledMeme({
      id: 'meme-b',
      createdAt: new Date('2026-11-10T00:00:00Z')
    })

    const night = await runMemeFillNight(STARTED_AT)

    expect(await readFill('meme-a')).toMatchObject({
      fillStatus: MemeFillStatus.FILLED
    })
    expect(await readFill('meme-b')).toMatchObject({
      fillStatus: MemeFillStatus.WAITING,
      fillAttempts: 0
    })
    expect(night.isSent).toBe(true)
  })

  it('should report a run killed mid-run once, then retry it like a failed run', async () => {
    stubBunnyAndGemini()
    await storeUnfilledMeme({
      id: 'meme-a',
      fillStatus: MemeFillStatus.RUNNING,
      fillAttempts: 1,
      updatedAt: STALE_RUN_STARTED_AT
    })

    const night = await runMemeFillNight(STARTED_AT)

    expect(captureWithFeature).toHaveBeenCalledExactlyOnceWith(
      new Error('Meme draft fill stopped mid-run: meme-a'),
      'meme-draft-fill'
    )
    expect(await readFill('meme-a')).toMatchObject({
      fillStatus: MemeFillStatus.FILLED,
      fillAttempts: 2
    })
    expect(night.digest.failures).toStrictEqual([])
  })

  it('should give up on a run killed mid-run at the last attempt, and list it without retrying it', async () => {
    const fetchMock = stubBunnyAndGemini()
    await storeUnfilledMeme({
      id: 'meme-a',
      fillStatus: MemeFillStatus.RUNNING,
      fillAttempts: 3,
      updatedAt: STALE_RUN_STARTED_AT
    })

    const night = await runMemeFillNight(STARTED_AT)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(await readFill('meme-a')).toMatchObject({
      fillStatus: MemeFillStatus.FAILED,
      fillAttempts: 3
    })
    expect(captureWithFeature).toHaveBeenCalledTimes(1)
    expect(night.digest.failures).toStrictEqual([
      {
        memeId: 'meme-a',
        attempts: 3,
        reason: 'Meme draft fill stopped mid-run: meme-a'
      }
    ])
  })
})
