import { MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'
import {
  buildPage,
  buildServerFnCall,
  pickVisibleMemes,
  readServerFnIds,
  type ServerFnCallParams
} from './catalogue'
import { PERF_MEMES } from './dataset'

const MEME_LOOKUP_ENDPOINTS = [
  'getMemeWithPlaybackUrl',
  'getMemePlaybackUrl',
  'getMeme'
] as const

const NOT_A_MEME_ID = 42
const SIGNED_IN_SAMPLE_SIZE = 3

const LIST_EDGE_INPUTS = [
  ['page 0', { page: 0 }],
  ['page 999', { page: 999 }],
  ['unknown category', { category: 'nope' }],
  ['bad category', { category: 'Not A Slug!' }],
  ['bad sort', { sort: 'loudest' }],
  ['query', { query: 'patron bureau' }],
  ['query no hit', { query: 'zzzzzz' }],
  ['not an object', 'all']
] as const

type ServerFnCase = Omit<ServerFnCallParams, 'ids'>

const findMemeWithStatus = (status: MemeStatus) => {
  return PERF_MEMES.find((meme) => {
    return meme.status === status
  })
}

type EdgeCasesParams = {
  buildDirectory: string
  sessionCookies: string[]
}

export const buildEdgeCases = async ({
  buildDirectory,
  sessionCookies
}: EdgeCasesParams) => {
  const ids = await readServerFnIds(buildDirectory)
  const pending = findMemeWithStatus(MemeStatus.PENDING)
  const archived = findMemeWithStatus(MemeStatus.ARCHIVED)
  const frenchOnly = pickVisibleMemes('fr').find((meme) => {
    return meme.contentLocale === MemeContentLocale.FR
  })
  const published = pickVisibleMemes('fr').slice(0, SIGNED_IN_SAMPLE_SIZE)
  const badMemeInputs = [
    ['unknown id', 'perf-does-not-exist'],
    ['pending', pending?.id],
    ['archived', archived?.id],
    ['bad input number', NOT_A_MEME_ID],
    ['bad input object', { id: 1 }]
  ] as const

  const memeLookups = MEME_LOOKUP_ENDPOINTS.flatMap((endpoint) => {
    return [
      ...badMemeInputs.map(([label, data]): ServerFnCase => {
        return { endpoint, data, locale: 'fr', name: `edge ${label}` }
      }),
      {
        endpoint,
        data: frenchOnly?.id,
        locale: 'en',
        name: 'edge french meme on en'
      } satisfies ServerFnCase,
      ...sessionCookies.flatMap((cookie, index) => {
        return [...published, pending].map((meme): ServerFnCase => {
          const label = meme === pending ? 'pending' : meme?.id

          return {
            endpoint,
            data: meme?.id,
            locale: 'fr',
            cookie,
            name: `as user ${index} ${label}`
          }
        })
      })
    ]
  })
  const listCases = LIST_EDGE_INPUTS.map(([label, data]): ServerFnCase => {
    return { endpoint: 'listMemes', data, locale: 'fr', name: `edge ${label}` }
  })
  const relatedCases = (
    [
      ['unknown meme', { memeId: 'perf-does-not-exist' }],
      ['missing id', {}],
      ['pending', { memeId: pending?.id }]
    ] as const
  ).map(([label, data]): ServerFnCase => {
    return {
      endpoint: 'listRelatedMemes',
      data,
      locale: 'fr',
      name: `edge ${label}`
    }
  })
  const signedInPages = sessionCookies.flatMap((cookie, index) => {
    return [
      `/memes/${published[0]?.id}`,
      `/memes/${pending?.id}`,
      '/memes/category/all',
      '/'
    ].map((path) => {
      return {
        ...buildPage({ endpoint: 'ssrMemePage', path, locale: 'fr', cookie }),
        name: `as user ${index} ${path}`
      }
    })
  })
  const edgePages = [
    '/memes/perf-does-not-exist',
    `/memes/${pending?.id}`,
    `/memes/${archived?.id}`,
    '/memes/category/nope',
    '/memes/category/all?page=999',
    '/memes/category/all?page=abc',
    '/memes/category/trending'
  ].map((path) => {
    return {
      ...buildPage({ endpoint: 'ssrMemePage', path, locale: 'fr' }),
      name: `edge ${path}`
    }
  })
  const serverFnCalls = await Promise.all(
    [...memeLookups, ...listCases, ...relatedCases].map((serverFnCase) => {
      return buildServerFnCall({ ids, ...serverFnCase })
    })
  )

  return [...serverFnCalls, ...signedInPages, ...edgePages]
}
