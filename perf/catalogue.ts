import { readFile } from 'node:fs/promises'
import { toJSONAsync } from 'seroval'
import { z } from 'zod'
import { MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'
import {
  PERF_CATEGORIES,
  PERF_MEMES,
  PERF_PASSWORD,
  PERF_USERS
} from './dataset'

export const PERF_BASE_URL = 'http://127.0.0.1:3100'

const SERVER_FN_ACCEPT =
  'application/x-tss-framed, application/x-ndjson, application/json'

const HOT_SERVER_FUNCTIONS = [
  'getMemeWithPlaybackUrl',
  'getMemePlaybackUrl',
  'listMemes',
  'listRelatedMemes',
  'getMeme'
] as const

type HotServerFunction = (typeof HOT_SERVER_FUNCTIONS)[number]

type PerfEndpoint =
  | HotServerFunction
  | 'ssrMemePage'
  | 'ssrCategoryPage'
  | 'ssrHome'

export const PERF_REQUEST_SCHEMA = z.object({
  endpoint: z.string(),
  name: z.string(),
  url: z.string(),
  headers: z.record(z.string(), z.string())
})

export type PerfRequest = z.infer<typeof PERF_REQUEST_SCHEMA>

type Locale = 'fr' | 'en'

type ServerFnIds = Record<HotServerFunction, string>

const SERVER_FN_MANIFEST_ENTRY =
  /"(?<id>[0-9a-f]{64})": \{\s*functionName: "(?<name>\w+)_createServerFn_handler"/gu

export const readServerFnIds = async (
  buildDirectory: string
): Promise<ServerFnIds> => {
  const manifestPath = `${buildDirectory}/server/_ssr/ssr.mjs`
  const manifest = await readFile(manifestPath, 'utf8')
  const idByName = new Map(
    [...manifest.matchAll(SERVER_FN_MANIFEST_ENTRY)].flatMap(({ groups }) => {
      return groups?.name && groups.id
        ? [[groups.name, groups.id] as const]
        : []
    })
  )
  const readId = (name: HotServerFunction) => {
    const id = idByName.get(name)

    if (!id) {
      throw new Error(`No server function ${name} in ${manifestPath}`)
    }

    return id
  }

  return {
    getMemeWithPlaybackUrl: readId('getMemeWithPlaybackUrl'),
    getMemePlaybackUrl: readId('getMemePlaybackUrl'),
    listMemes: readId('listMemes'),
    listRelatedMemes: readId('listRelatedMemes'),
    getMeme: readId('getMeme')
  }
}

const VISIBLE_CONTENT_LOCALES = {
  fr: [MemeContentLocale.FR, MemeContentLocale.EN, MemeContentLocale.UNIVERSAL],
  en: [MemeContentLocale.EN, MemeContentLocale.UNIVERSAL]
} as const satisfies Record<Locale, readonly MemeContentLocale[]>

const toLocaleCookie = (locale: Locale) => {
  return `PARAGLIDE_LOCALE=${locale}`
}

export const pickVisibleMemes = (locale: Locale) => {
  const visibleContentLocales: readonly string[] =
    VISIBLE_CONTENT_LOCALES[locale]

  return PERF_MEMES.filter((meme) => {
    return (
      meme.status === MemeStatus.PUBLISHED &&
      visibleContentLocales.includes(meme.contentLocale)
    )
  })
}

export type ServerFnCallParams = {
  ids: ServerFnIds
  endpoint: HotServerFunction
  data: unknown
  locale: Locale
  name: string
  cookie?: string
}

export const buildServerFnCall = async ({
  ids,
  endpoint,
  data,
  locale,
  name,
  cookie
}: ServerFnCallParams): Promise<PerfRequest> => {
  const payload = JSON.stringify(await toJSONAsync({ data }))

  return {
    endpoint,
    name,
    url: `${PERF_BASE_URL}/_serverFn/${ids[endpoint]}?${new URLSearchParams({ payload }).toString()}`,
    headers: {
      'x-tsr-serverFn': 'true',
      'sec-fetch-site': 'same-origin',
      referer: `${PERF_BASE_URL}/`,
      accept: SERVER_FN_ACCEPT,
      cookie: [toLocaleCookie(locale), cookie].filter(Boolean).join('; ')
    }
  }
}

type PageParams = {
  endpoint: PerfEndpoint
  path: string
  locale: Locale
  cookie?: string
}

export const buildPage = ({
  endpoint,
  path,
  locale,
  cookie
}: PageParams): PerfRequest => {
  const prefix = locale === 'en' ? '/en' : ''

  return {
    endpoint,
    name: `${locale} ${path}`,
    url: `${PERF_BASE_URL}${prefix}${path}`,
    headers: {
      accept: 'text/html',
      cookie: [toLocaleCookie(locale), cookie].filter(Boolean).join('; ')
    }
  }
}

const LOCALES = ['fr', 'en'] as const satisfies readonly Locale[]
const LIBRARY_SORTS = [undefined, 'new', 'popular'] as const
const FIRST_PAGE = 1
const LIBRARY_PAGE_COUNT = 3
const LIBRARY_PAGES = Array.from({ length: LIBRARY_PAGE_COUNT }, (_, index) => {
  return FIRST_PAGE + index
})

const buildLibraryFilters = () => {
  const slugs = [
    undefined,
    ...PERF_CATEGORIES.map((category) => {
      return category.slug
    })
  ]

  return slugs.flatMap((category) => {
    return LIBRARY_SORTS.flatMap((sort) => {
      return LIBRARY_PAGES.map((page) => {
        return { category, sort, page }
      })
    })
  })
}

type CategoryPagePathParams = ReturnType<typeof buildLibraryFilters>[number]

const toCategoryPagePath = ({
  category,
  sort,
  page
}: CategoryPagePathParams) => {
  const search = new URLSearchParams(
    Object.entries({ sort, page })
      .filter(([, value]) => {
        return value !== undefined && value !== FIRST_PAGE
      })
      .map(([key, value]) => {
        return [key, String(value)]
      })
  ).toString()

  return `/memes/category/${category ?? 'all'}${search ? `?${search}` : ''}`
}

const buildMemeRequests = (ids: ServerFnIds, locale: Locale) => {
  return pickVisibleMemes(locale).flatMap((meme) => {
    const name = `${locale} ${meme.id}`
    const lookups = (
      ['getMemeWithPlaybackUrl', 'getMemePlaybackUrl', 'getMeme'] as const
    ).map((endpoint) => {
      return buildServerFnCall({ ids, endpoint, data: meme.id, locale, name })
    })

    return [
      ...lookups,
      buildServerFnCall({
        ids,
        endpoint: 'listRelatedMemes',
        data: { memeId: meme.id },
        locale,
        name
      }),
      Promise.resolve(
        buildPage({
          endpoint: 'ssrMemePage',
          path: `/memes/${meme.id}`,
          locale
        })
      )
    ]
  })
}

const buildLibraryRequests = (ids: ServerFnIds, locale: Locale) => {
  return buildLibraryFilters().flatMap((filters) => {
    const data = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => {
        return value !== undefined
      })
    )
    const label = `${filters.category ?? 'all'} ${filters.sort ?? 'trending'} ${filters.page}`

    return [
      buildServerFnCall({
        ids,
        endpoint: 'listMemes',
        data,
        locale,
        name: `${locale} ${label}`
      }),
      Promise.resolve(
        buildPage({
          endpoint: 'ssrCategoryPage',
          path: toCategoryPagePath(filters),
          locale
        })
      )
    ]
  })
}

export const buildCatalogue = async (buildDirectory: string) => {
  const ids = await readServerFnIds(buildDirectory)

  return Promise.all(
    LOCALES.flatMap((locale) => {
      return [
        ...buildMemeRequests(ids, locale),
        ...buildLibraryRequests(ids, locale),
        Promise.resolve(buildPage({ endpoint: 'ssrHome', path: '/', locale }))
      ]
    })
  )
}

export const signInPerfUsers = async (count: number) => {
  return Promise.all(
    PERF_USERS.slice(0, count).map(async (user) => {
      const response = await fetch(`${PERF_BASE_URL}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: PERF_BASE_URL },
        body: JSON.stringify({ email: user.email, password: PERF_PASSWORD })
      })

      if (!response.ok) {
        throw new Error(`Sign-in of ${user.email} failed: ${response.status}`)
      }

      return response.headers
        .getSetCookie()
        .map((cookie) => {
          return cookie.split(';')[0]
        })
        .join('; ')
    })
  )
}
