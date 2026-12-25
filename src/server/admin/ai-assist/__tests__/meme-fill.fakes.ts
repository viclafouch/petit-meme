import { vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { DEFAULT_MEME_TITLE } from '~/constants/meme'
import { storeMeme } from '~/db/__tests__/rows.fakes'
import { db } from '~/db/client.server'
import { MemeContentLocale, MemeFillStatus, MemeStatus } from '~/db/enums'
import type { MemeDraft } from '~/server/admin/ai-assist/meme-draft.server'

export const MEME_ID = 'meme-id'
const BUNNY_ID = 'bunny-video-id'
const GEMINI_FILE_NAME = 'files/meme-video'
const GEMINI_FILE = {
  name: GEMINI_FILE_NAME,
  mimeType: 'video/mp4',
  state: 'ACTIVE',
  uri: `https://generativelanguage.googleapis.com/v1beta/${GEMINI_FILE_NAME}`
}
const GEMINI_UPLOAD_SESSION_URL =
  'https://generativelanguage.googleapis.com/upload/session/meme-video'

const CATEGORIES = [
  {
    id: 'category-films',
    slug: 'films',
    title: 'Films',
    keywords: ['cinéma'],
    english: { title: 'Movies', keywords: ['cinema'] }
  },
  {
    id: 'category-animals',
    slug: 'animaux',
    title: 'Animaux',
    keywords: ['chat'],
    english: { title: 'Animals', keywords: ['cat'] }
  }
]

export const DRAFT: MemeDraft = {
  title: 'Tobey Maguire qui rigole - Spider-Man 3',
  source: 'Spider-Man 3',
  description: 'Découvrez et téléchargez ce mème de Tobey Maguire qui rigole.',
  keywords: ['rigoler', 'marrant', 'bully', 'peter', 'parker'],
  contentLocale: MemeContentLocale.FR,
  categorySlugs: ['films'],
  doubt: ''
}

export const ENGLISH_TRANSLATION = {
  title: 'Tobey Maguire laughing - Spider-Man 3',
  description: 'Discover and download this meme of Tobey Maguire laughing.',
  keywords: ['Laugh', 'funny', 'bully', 'peter', 'parker']
}

const readFetchUrl = (input: string | URL | Request) => {
  return input instanceof Request ? input.url : String(input)
}

const matchIsGeneration = (url: string) => {
  return url.includes('GenerateContent') || url.includes(':generateContent')
}

const matchIsDraftGeneration = (url: string) => {
  return matchIsGeneration(url) && !url.includes('flash-lite')
}

const buildGeneration = (output: unknown) => {
  return {
    candidates: [
      {
        content: { role: 'model', parts: [{ text: JSON.stringify(output) }] },
        finishReason: 'STOP'
      }
    ]
  }
}

const respondToGeneration = (url: string, output: unknown) => {
  if (!url.includes(':streamGenerateContent')) {
    return Response.json(buildGeneration(output))
  }

  return new Response(`data: ${JSON.stringify(buildGeneration(output))}\n\n`, {
    headers: { 'content-type': 'text/event-stream' }
  })
}

type GeminiFakeParams = {
  originalStatus?: number
  generationStatuses?: number[]
  draft?: typeof DRAFT
  englishTranslation?: typeof ENGLISH_TRANSLATION
  onDraftGeneration?: () => void | Promise<void>
}

export const stubBunnyAndGemini = ({
  originalStatus = HTTP_STATUS.OK,
  generationStatuses = [],
  draft = DRAFT,
  englishTranslation = ENGLISH_TRANSLATION,
  onDraftGeneration
}: GeminiFakeParams = {}) => {
  const pendingGenerationStatuses = [...generationStatuses]
  const fetchMock = vi.fn(
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = readFetchUrl(input)
      const method =
        init?.method ?? (input instanceof Request ? input.method : 'GET')

      if (url.includes(`/${BUNNY_ID}`) && url.includes('/original')) {
        return new Response(new Blob(['video'], { type: 'video/mp4' }), {
          status: originalStatus
        })
      }

      if (url.includes('/upload/v1beta/files')) {
        return new Response('{}', {
          headers: { 'x-goog-upload-url': GEMINI_UPLOAD_SESSION_URL }
        })
      }

      if (url.startsWith(GEMINI_UPLOAD_SESSION_URL)) {
        return Response.json(
          { file: GEMINI_FILE },
          { headers: { 'x-goog-upload-status': 'final' } }
        )
      }

      if (url.includes(`/${GEMINI_FILE_NAME}`)) {
        return Response.json(method === 'DELETE' ? {} : GEMINI_FILE)
      }

      if (matchIsGeneration(url) && url.includes('flash-lite')) {
        return respondToGeneration(url, { en: englishTranslation })
      }

      if (matchIsDraftGeneration(url)) {
        await onDraftGeneration?.()
        const status = pendingGenerationStatuses.shift()

        if (status !== undefined) {
          return Response.json(
            { error: { code: status, message: 'high demand' } },
            { status }
          )
        }

        return respondToGeneration(url, draft)
      }

      throw new Error(`Unexpected fetch: ${method} ${url}`)
    }
  )
  vi.stubGlobal('fetch', fetchMock)

  return fetchMock
}

type FetchMock = ReturnType<typeof stubBunnyAndGemini>

export const readDraftPrompts = (fetchMock: FetchMock) => {
  return fetchMock.mock.calls
    .filter(([input]) => {
      return matchIsDraftGeneration(readFetchUrl(input))
    })
    .map(([, init]) => {
      return typeof init?.body === 'string' ? init.body : ''
    })
}

export const countGenerationCalls = (fetchMock: FetchMock) => {
  return fetchMock.mock.calls.filter(([input]) => {
    return matchIsGeneration(readFetchUrl(input))
  }).length
}

export const startFillTest = (now: Date) => {
  vi.useFakeTimers({ toFake: ['Date'], now })
  vi.stubEnv('GEMINI_API_KEY', 'gemini-key')
  vi.stubEnv('BUNNY_TOKEN_AUTH_KEY', 'token-auth-key-of-at-least-32-chars')
  vi.stubEnv('BUNNY_ORIGINAL_ACCESS_KEY', 'original-access-key')
}

export const resetFillTest = () => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.clearAllMocks()
}

export const storeCategories = async () => {
  await db.orm.public.Category.createAndCount(
    CATEGORIES.map(({ english: _english, ...category }) => {
      return category
    })
  )
  await db.orm.public.CategoryTranslation.createAndCount(
    CATEGORIES.map(({ id, english }) => {
      return { categoryId: id, locale: 'en', ...english }
    })
  )
}

export const storeUnfilledMeme = async ({
  id = MEME_ID,
  ...meme
}: Partial<Parameters<typeof storeMeme>[0]> = {}) => {
  await storeMeme({
    id,
    title: DEFAULT_MEME_TITLE,
    status: MemeStatus.PENDING,
    fillStatus: MemeFillStatus.WAITING,
    video: { bunnyId: `${BUNNY_ID}-${id}` },
    ...meme
  })
}

export const readFill = (memeId = MEME_ID) => {
  return db.orm.public.Meme.whereUnique({ id: memeId })
    .select(
      'title',
      'description',
      'keywords',
      'contentLocale',
      'fillStatus',
      'fillAttempts',
      'fillDoubt',
      'fillSuggestion'
    )
    .firstOrThrow()
}

export const readTranslations = () => {
  return db.orm.public.MemeTranslation.where({ memeId: MEME_ID })
    .select('locale', 'title', 'description', 'keywords')
    .orderBy((translation) => {
      return translation.locale.asc()
    })
    .all()
    .toArray()
}

export const readCategoryIds = async () => {
  const links = await db.orm.public.MemeCategory.where({ memeId: MEME_ID })
    .select('categoryId')
    .all()

  return links.map(({ categoryId }) => {
    return categoryId
  })
}
