import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { waitUntil } from '@vercel/functions'
import { HTTP_STATUS } from '~/constants/http'
import { DEFAULT_MEME_TITLE } from '~/constants/meme'
import { cutDatabase } from '~/db/__tests__/rows.fakes'
import { db } from '~/db/client.server'
import { MemeContentLocale, MemeFillStatus } from '~/db/enums'
import { captureWithFeature } from '~/lib/sentry'
import {
  countGenerationCalls,
  DRAFT,
  ENGLISH_TRANSLATION,
  MEME_ID,
  readCategoryIds,
  readDraftPrompts,
  readFill,
  readTranslations,
  resetFillTest,
  startFillTest,
  storeCategories,
  storeUnfilledMeme,
  stubBunnyAndGemini
} from '~/server/admin/ai-assist/__tests__/meme-fill.fakes'
import {
  fillMemeDraft,
  startMemeFill
} from '~/server/admin/ai-assist/meme-fill.server'
import { syncMemeToAllIndices } from '~/server/meme/meme-index-sync.server'

vi.mock(
  import('~/server/meme/meme-index-sync.server'),
  async (importOriginal) => {
    return {
      ...(await importOriginal()),
      syncMemeToAllIndices: vi.fn<typeof syncMemeToAllIndices>()
    }
  }
)

vi.mock(import('@vercel/functions'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    waitUntil: vi.fn<typeof waitUntil>()
  }
})

vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

const CLAIMED_AT = new Date('2026-11-09T12:00:00Z')
const SAVED_AT = new Date('2026-11-09T12:01:00Z')
const STALE_RUN_STARTED_AT = new Date('2026-11-09T11:46:39Z')
const LIVE_RUN_STARTED_AT = new Date('2026-11-09T11:46:41Z')

const DRAFT_RECORD = {
  title: DRAFT.title,
  description: DRAFT.description,
  keywords: DRAFT.keywords
}

const FILLED_MEME = {
  ...DRAFT_RECORD,
  contentLocale: MemeContentLocale.FR,
  fillStatus: MemeFillStatus.FILLED,
  fillAttempts: 1,
  fillDoubt: '',
  fillSuggestion: null
}

const saveAsCreator = async () => {
  vi.setSystemTime(SAVED_AT)
  await db.orm.public.Meme.where({ id: MEME_ID }).updateAndCount({
    keywords: ['maguire']
  })
}

const SUGGESTED_MEME = {
  title: DEFAULT_MEME_TITLE,
  description: '',
  keywords: ['maguire'],
  contentLocale: MemeContentLocale.FR,
  fillStatus: MemeFillStatus.FILLED,
  fillAttempts: 1,
  fillDoubt: '',
  fillSuggestion: { fr: DRAFT_RECORD }
}

const settleBackgroundRun = async () => {
  const [run] = vi.mocked(waitUntil).mock.calls.at(-1) ?? []

  await run
}

describe('fillMemeDraft', () => {
  beforeEach(async () => {
    startFillTest(CLAIMED_AT)
    await storeCategories()
  })

  afterEach(() => {
    resetFillTest()
  })

  it('should write the Gemini record into a waiting draft', async () => {
    stubBunnyAndGemini()
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(await readFill()).toStrictEqual(FILLED_MEME)
    expect(await readTranslations()).toStrictEqual([
      { locale: 'fr', ...DRAFT_RECORD }
    ])
    expect(await readCategoryIds()).toStrictEqual(['category-films'])
    expect(syncMemeToAllIndices).toHaveBeenCalledTimes(1)
    expect(captureWithFeature).not.toHaveBeenCalled()
  })

  it('should keep only the keywords that add a word absent from the title, the description and the chosen Categories', async () => {
    stubBunnyAndGemini({
      draft: {
        ...DRAFT,
        keywords: ['rigoler', 'tobey', 'téléchargez', 'cinema', 'chat']
      }
    })
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(await readFill()).toStrictEqual({
      ...FILLED_MEME,
      keywords: ['rigoler', 'chat']
    })
  })

  it('should show Gemini the keywords of each Category, so the draft keywords can avoid them', async () => {
    const fetchMock = stubBunnyAndGemini()
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(readDraftPrompts(fetchMock)).toStrictEqual([
      expect.stringContaining('cinéma')
    ])
  })

  it('should let Gemini pick only the slugs of existing Categories', async () => {
    const fetchMock = stubBunnyAndGemini()
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(readDraftPrompts(fetchMock)).toStrictEqual([
      expect.stringContaining('"enum":["films","animaux"]')
    ])
  })

  it('should claim a run left running past the function limit, and count the attempt', async () => {
    stubBunnyAndGemini()
    await storeUnfilledMeme({
      fillStatus: MemeFillStatus.RUNNING,
      fillAttempts: 1,
      fillSuggestion: { fr: DRAFT_RECORD },
      updatedAt: STALE_RUN_STARTED_AT
    })

    await fillMemeDraft(MEME_ID)

    expect(await readFill()).toStrictEqual({ ...FILLED_MEME, fillAttempts: 2 })
  })

  it('should retry Gemini after a 503 and still fill the draft', async () => {
    const fetchMock = stubBunnyAndGemini({
      generationStatuses: [HTTP_STATUS.SERVICE_UNAVAILABLE]
    })
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(countGenerationCalls(fetchMock)).toBe(2)
    expect(await readFill()).toStrictEqual(FILLED_MEME)
    expect(captureWithFeature).not.toHaveBeenCalled()
  })

  it('should start nothing for a Meme deleted', async () => {
    const fetchMock = stubBunnyAndGemini()

    await fillMemeDraft(MEME_ID)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(captureWithFeature).not.toHaveBeenCalled()
  })

  it.each([
    [MemeFillStatus.RUNNING, LIVE_RUN_STARTED_AT],
    [MemeFillStatus.FILLED, STALE_RUN_STARTED_AT]
  ])(
    'should start nothing for a Meme already claimed, whose fill is %s',
    async (fillStatus, updatedAt) => {
      const fetchMock = stubBunnyAndGemini()
      await storeUnfilledMeme({ fillStatus, updatedAt })

      await fillMemeDraft(MEME_ID)

      expect(fetchMock).not.toHaveBeenCalled()
      expect(await readFill()).toMatchObject({ fillStatus, fillAttempts: 0 })
    }
  )

  it('should keep the record as a suggestion, without touching the Meme, when the Creator saved it during the run', async () => {
    stubBunnyAndGemini({ onDraftGeneration: saveAsCreator })
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(await readFill()).toStrictEqual(SUGGESTED_MEME)
    expect(await readTranslations()).toStrictEqual([])
    expect(await readCategoryIds()).toStrictEqual([])
    expect(syncMemeToAllIndices).not.toHaveBeenCalled()
    expect(captureWithFeature).not.toHaveBeenCalled()
  })

  it('should mark the draft failed, and report once, when Gemini rejects the run', async () => {
    stubBunnyAndGemini({ generationStatuses: [HTTP_STATUS.BAD_REQUEST] })
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(await readFill()).toMatchObject({
      title: DEFAULT_MEME_TITLE,
      fillStatus: MemeFillStatus.FAILED
    })
    expect(captureWithFeature).toHaveBeenCalledExactlyOnceWith(
      expect.any(Error),
      'meme-draft-fill'
    )
  })

  it('should mark the draft failed without calling Gemini, and report once, when Bunny has no original', async () => {
    const fetchMock = stubBunnyAndGemini({
      originalStatus: HTTP_STATUS.NOT_FOUND
    })
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(await readFill()).toMatchObject({
      title: DEFAULT_MEME_TITLE,
      fillStatus: MemeFillStatus.FAILED
    })
    expect(captureWithFeature).toHaveBeenCalledTimes(1)
  })

  it('should settle and report once when the database fails', async () => {
    stubBunnyAndGemini()
    cutDatabase()

    await expect(fillMemeDraft(MEME_ID)).resolves.toBeUndefined()
    expect(captureWithFeature).toHaveBeenCalledTimes(1)
  })

  it('should store the French record and its English translation for a universal Meme', async () => {
    stubBunnyAndGemini({
      draft: { ...DRAFT, contentLocale: MemeContentLocale.UNIVERSAL }
    })
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    expect(await readTranslations()).toStrictEqual([
      {
        locale: 'en',
        ...ENGLISH_TRANSLATION,
        keywords: ['laugh', 'funny', 'bully', 'peter', 'parker']
      },
      { locale: 'fr', ...DRAFT_RECORD }
    ])
  })

  it('should replace the translations the draft no longer needs', async () => {
    stubBunnyAndGemini()
    await storeUnfilledMeme()
    await db.orm.public.MemeTranslation.createAndCount([
      { memeId: MEME_ID, locale: 'fr', title: DEFAULT_MEME_TITLE },
      { memeId: MEME_ID, locale: 'en', title: DEFAULT_MEME_TITLE }
    ])

    await fillMemeDraft(MEME_ID)

    expect(await readTranslations()).toStrictEqual([
      { locale: 'fr', ...DRAFT_RECORD }
    ])
  })

  it('should keep only the English keywords that add a word absent from the English title, description and chosen Categories', async () => {
    stubBunnyAndGemini({
      draft: { ...DRAFT, contentLocale: MemeContentLocale.UNIVERSAL },
      englishTranslation: {
        ...ENGLISH_TRANSLATION,
        keywords: ['laugh', 'Tobey', 'download', 'movies', 'cinema', 'cat']
      }
    })
    await storeUnfilledMeme()

    await fillMemeDraft(MEME_ID)

    const [englishRecord] = await readTranslations()

    expect(englishRecord).toStrictEqual({
      locale: 'en',
      ...ENGLISH_TRANSLATION,
      keywords: ['laugh', 'cat']
    })
  })

  it('should start AI Assist on a Meme that is not running, and write the record with the context of the Creator', async () => {
    const fetchMock = stubBunnyAndGemini({ onDraftGeneration: saveAsCreator })
    await storeUnfilledMeme({ fillStatus: MemeFillStatus.NONE })

    await expect(
      startMemeFill({ memeId: MEME_ID, customPrompt: 'Le chat de Shrek' })
    ).resolves.toBe(true)

    await settleBackgroundRun()

    expect(readDraftPrompts(fetchMock)).toStrictEqual([
      expect.stringContaining('Le chat de Shrek')
    ])
    expect(await readFill()).toStrictEqual(SUGGESTED_MEME)
  })

  it('should refuse AI Assist while a run is in flight', async () => {
    const fetchMock = stubBunnyAndGemini()
    await storeUnfilledMeme({
      fillStatus: MemeFillStatus.RUNNING,
      updatedAt: LIVE_RUN_STARTED_AT
    })

    await expect(
      startMemeFill({ memeId: MEME_ID, customPrompt: '' })
    ).resolves.toBe(false)

    expect(waitUntil).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
