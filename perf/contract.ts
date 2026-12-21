import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import type { PerfRequest } from './catalogue'

export const CONTRACT_LOCK_PATH = 'perf/contract.lock.json'
const CONTRACT_BODIES_DIRECTORY = 'perf/.run/contract'
const CONTRACT_CONCURRENCY = 8
const BODY_FILE_NAME_LENGTH = 24
const DAY_MS = 86_400_000
const ANCHOR_OFFSET_DIGITS = 6

const KEY_HEADERS = [
  'content-type',
  'cache-control',
  'vary',
  'location',
  'x-tss-serialized',
  'x-tss-raw',
  'retry-after',
  'x-robots-tag',
  'content-language'
] as const

const CONTRACT_ENTRY_SCHEMA = z.object({
  status: z.number(),
  headers: z.record(z.string(), z.string()),
  setCookies: z.array(z.string()),
  bodyHash: z.string()
})

const CONTRACT_LOCK_SCHEMA = z.object({
  entries: z.record(z.string(), CONTRACT_ENTRY_SCHEMA)
})

type ContractEntry = z.infer<typeof CONTRACT_ENTRY_SCHEMA>

const SIGNED_PLAYBACK_TOKEN = /bcdn_token=HS256-[\w-]+/gu
const SIGNED_PLAYBACK_EXPIRY = /([?&;]|%26)expires(=|%3D)\d+/gu
const SIGNED_FILE_TOKEN = /token=[\w-]{20,}/gu
const ALGOLIA_QUERY_ID_IN_HTML = /queryID:"[\da-f]{32}"/gu
const ALGOLIA_QUERY_ID_IN_SEROVAL_KEY =
  /"queryID"(,|:)("|\{"t":1,"s":")?[\da-f]{32}/gu
const ALGOLIA_QUERY_ID_IN_SEROVAL_VALUE = /\{"t":1,"s":"[\da-f]{32}"\}/gu
const HASHED_BUILD_ASSET =
  /\/assets\/[\w.-]+?-[\w-]{8}\.(js|css|woff2|png|svg|webp)/gu
const RENDER_TIMESTAMP_MS = /\b1[78]\d{11}\b/gu
const ISO_DATE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z/gu
const TIME_ELEMENT_WORDING = /<time dateTime="([^"]*)"[^>]*>[^<]*<\/time>/gu

const toDaysFromSeedDay = (date: string, seedDay: number) => {
  const offset = Date.parse(date) - seedDay
  const sign = offset >= 0 ? '+' : ''

  return `<anchor${sign}${(offset / DAY_MS).toFixed(ANCHOR_OFFSET_DIGITS)}d>`
}

const replaceRunDependentValues = (body: string, seedDay: number) => {
  return body
    .replaceAll(SIGNED_PLAYBACK_TOKEN, 'bcdn_token=<token>')
    .replaceAll(SIGNED_PLAYBACK_EXPIRY, '$1expires$2<expires>')
    .replaceAll(SIGNED_FILE_TOKEN, 'token=<token>')
    .replaceAll(ALGOLIA_QUERY_ID_IN_HTML, 'queryID:"<query-id>"')
    .replaceAll(ALGOLIA_QUERY_ID_IN_SEROVAL_KEY, '"queryID"$1$2<query-id>')
    .replaceAll(ALGOLIA_QUERY_ID_IN_SEROVAL_VALUE, '{"t":1,"s":"<query-id>"}')
    .replaceAll(HASHED_BUILD_ASSET, '/assets/<asset>.$1')
    .replaceAll(RENDER_TIMESTAMP_MS, '<now>')
    .replaceAll(ISO_DATE, (date) => {
      return toDaysFromSeedDay(date, seedDay)
    })
    .replaceAll(TIME_ELEMENT_WORDING, '<time dateTime="$1"/>')
}

const SEROVAL_UNDEFINED = '{"t":2,"s":1}'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

const JSON_SCHEMA: z.ZodType<Json> = z.json()

const matchIsJsonObject = (value: Json): value is Record<string, Json> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const SEROVAL_PROPERTIES_SCHEMA = z.object({
  k: z.array(z.string()),
  v: z.array(JSON_SCHEMA)
})

const dropUndefinedSerovalProperties = (node: Json): Json => {
  if (Array.isArray(node)) {
    return node.map(dropUndefinedSerovalProperties)
  }

  if (!matchIsJsonObject(node)) {
    return node
  }

  const pruned = Object.fromEntries(
    Object.entries(node).map(([key, value]) => {
      return [key, dropUndefinedSerovalProperties(value)]
    })
  )
  const properties = SEROVAL_PROPERTIES_SCHEMA.safeParse(node.p)

  if (!properties.success) {
    return pruned
  }

  const kept = properties.data.k.flatMap((key, index) => {
    const value = properties.data.v[index] ?? null

    return JSON.stringify(value) === SEROVAL_UNDEFINED
      ? []
      : [[key, dropUndefinedSerovalProperties(value)] as const]
  })

  const originalProperties = node.p ?? null
  const otherProperties = matchIsJsonObject(originalProperties)
    ? originalProperties
    : {}

  return {
    ...pruned,
    p: {
      ...otherProperties,
      k: kept.map(([key]) => {
        return key
      }),
      v: kept.map(([, value]) => {
        return value
      })
    }
  }
}

const parseJson = (text: string) => {
  try {
    return JSON_SCHEMA.safeParse(JSON.parse(text))
  } catch {
    return null
  }
}

const dropUndefinedProperties = (text: string) => {
  const parsed = parseJson(text)

  return parsed?.success
    ? JSON.stringify(dropUndefinedSerovalProperties(parsed.data))
    : text
}

const NOT_FOUND = -1
const CLOSED_BOUNDARY = '<!--/$-->'

const findClosingTag = (html: string, from: number, tag: string) => {
  const pattern = new RegExp(`<${tag}[\\s>]|</${tag}>`, 'gu')
  pattern.lastIndex = from
  let depth = 0

  for (const match of html.matchAll(pattern)) {
    depth += match[0].startsWith('</') ? -1 : 1

    if (depth === 0) {
      return match.index
    }
  }

  return NOT_FOUND
}

const findBoundaryEnd = (html: string, from: number) => {
  const pattern = /<!--\$[?!]?-->|<!--\/\$-->/gu
  pattern.lastIndex = from
  let depth = 0

  for (const match of html.matchAll(pattern)) {
    depth += match[0] === CLOSED_BOUNDARY ? -1 : 1

    if (depth === 0) {
      return match.index
    }
  }

  return NOT_FOUND
}

const cutHiddenSegment = (html: string, segmentId: string) => {
  const segmentOpening = `<div hidden id="${segmentId}">`
  const segmentStart = html.indexOf(segmentOpening)
  const segmentEnd = findClosingTag(html, segmentStart, 'div')

  if (segmentStart === NOT_FOUND || segmentEnd === NOT_FOUND) {
    return null
  }

  return {
    content: html.slice(segmentStart + segmentOpening.length, segmentEnd),
    rest: html.slice(0, segmentStart) + html.slice(segmentEnd + '</div>'.length)
  }
}

const fillStreamedPlaceholders = (html: string) => {
  return [...html.matchAll(/\$RS\("(S:\d+)","(P:\d+)"\)/gu)].reduce(
    (resolved, [, segmentId = '', placeholderId = '']) => {
      const placeholder = `<template id="${placeholderId}"></template>`
      const segment = cutHiddenSegment(resolved, segmentId)

      if (!segment || !resolved.includes(placeholder)) {
        return resolved
      }

      return segment.rest.replace(placeholder, () => {
        return segment.content
      })
    },
    html
  )
}

const revealStreamedBoundaries = (html: string) => {
  return [...html.matchAll(/\$R[CR]\("(B:\d+)","(S:\d+)"/gu)].reduce(
    (resolved, [, boundaryId = '', segmentId = '']) => {
      const segment = cutHiddenSegment(resolved, segmentId)
      const boundaryStart = resolved.indexOf(
        `<!--$?--><template id="${boundaryId}"></template>`
      )

      if (!segment || boundaryStart === NOT_FOUND) {
        return resolved
      }

      const boundaryEnd = findBoundaryEnd(segment.rest, boundaryStart)

      if (boundaryEnd === NOT_FOUND) {
        return segment.rest
      }

      return `${segment.rest.slice(0, boundaryStart)}<!--$-->${segment.content}${segment.rest.slice(boundaryEnd)}`
    },
    fillStreamedPlaceholders(html)
  )
}

const HYDRATION_SCRIPT =
  /<script(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/gu

const keepRenderedMarkup = (html: string) => {
  return revealStreamedBoundaries(html).replaceAll(HYDRATION_SCRIPT, '')
}

const toComparableBody = (text: string, contentType: string) => {
  if (contentType.includes('json')) {
    return dropUndefinedProperties(text)
  }

  return contentType.includes('html') ? keepRenderedMarkup(text) : text
}

const hashBody = (body: string) => {
  return createHash('sha256').update(body).digest('hex')
}

const toFileName = (key: string) => {
  return hashBody(key).slice(0, BODY_FILE_NAME_LENGTH)
}

const toVisitorAddress = (key: string) => {
  const [first = 1, second = 1, third = 1] = createHash('sha256')
    .update(key)
    .digest()

  return `10.${first}.${second}.${third}`
}

const toCookieShape = (cookie: string) => {
  const [pair = '', ...attributes] = cookie.split(';')
  const name = pair.split('=')[0] ?? ''

  return [
    name,
    ...attributes.map((attribute) => {
      return attribute.trim().replace(/^(expires|max-age)=.*/iu, '$1=<time>')
    })
  ].join('; ')
}

type FetchEntryParams = {
  request: PerfRequest
  key: string
  seedDay: number
}

const fetchEntry = async ({ request, key, seedDay }: FetchEntryParams) => {
  const response = await fetch(request.url, {
    headers: { ...request.headers, 'x-real-ip': toVisitorAddress(key) },
    redirect: 'manual'
  })
  const text = await response.text()
  const body = replaceRunDependentValues(
    toComparableBody(text, response.headers.get('content-type') ?? ''),
    seedDay
  )
  const headers = Object.fromEntries(
    KEY_HEADERS.flatMap((name) => {
      const value = response.headers.get(name)

      return value === null
        ? []
        : [[name, replaceRunDependentValues(value, seedDay)]]
    })
  )

  return {
    entry: {
      status: response.status,
      headers,
      setCookies: response.headers.getSetCookie().map(toCookieShape).toSorted(),
      bodyHash: hashBody(body)
    } satisfies ContractEntry,
    body
  }
}

export const toContractKey = (request: PerfRequest) => {
  const caller = request.headers.cookie?.includes('session')
    ? 'signed-in'
    : 'visitor'

  return `${request.endpoint} ${request.name} ${caller}`
}

const mapWithConcurrency = async <TItem, TResult>(
  items: readonly TItem[],
  map: (item: TItem) => Promise<TResult>
) => {
  const results: TResult[] = []
  let next = 0

  const takeNextUntilDone = async (): Promise<void> => {
    const item = items[next]

    if (item === undefined) {
      return
    }

    const index = next
    next += 1
    results[index] = await map(item)

    return takeNextUntilDone()
  }

  await Promise.all(
    Array.from({ length: CONTRACT_CONCURRENCY }, takeNextUntilDone)
  )

  return results
}

const loadEachEndpointOnce = async (requests: readonly PerfRequest[]) => {
  const firstOfEachEndpoint = [
    ...Map.groupBy(requests, (request) => {
      return request.endpoint
    }).values()
  ].flatMap((group) => {
    return group.slice(0, 1)
  })

  await mapWithConcurrency(firstOfEachEndpoint, async (request) => {
    const response = await fetch(request.url, { headers: request.headers })
    await response.arrayBuffer()
  })
}

const fetchAll = async (requests: readonly PerfRequest[], seedDay: number) => {
  await loadEachEndpointOnce(requests)

  return mapWithConcurrency(requests, async (request) => {
    const key = toContractKey(request)
    const { entry, body } = await fetchEntry({ request, key, seedDay })

    return { key, entry, body: `${key}\n${request.url}\n\n${body}` }
  })
}

const writeBodies = async (
  directory: string,
  results: readonly { key: string; body: string }[]
) => {
  await mkdir(directory, { recursive: true })
  await Promise.all(
    results.map(({ key, body }) => {
      return writeFile(`${directory}/${toFileName(key)}.txt`, body)
    })
  )
}

const listDifferences = (expected: ContractEntry, actual: ContractEntry) => {
  return [
    expected.status === actual.status
      ? null
      : `status ${expected.status} → ${actual.status}`,
    JSON.stringify(expected.headers) === JSON.stringify(actual.headers)
      ? null
      : `headers ${JSON.stringify(expected.headers)} → ${JSON.stringify(actual.headers)}`,
    JSON.stringify(expected.setCookies) === JSON.stringify(actual.setCookies)
      ? null
      : `set-cookie ${JSON.stringify(expected.setCookies)} → ${JSON.stringify(actual.setCookies)}`,
    expected.bodyHash === actual.bodyHash ? null : 'body differs'
  ].filter(Boolean)
}

const serializeOnePathPerLine = (
  entries: readonly (readonly [string, ContractEntry])[]
) => {
  const lines = entries.map(([key, entry]) => {
    return `${JSON.stringify(key)}:${JSON.stringify(entry)}`
  })

  return `{"entries":{\n${lines.join(',\n')}\n}}\n`
}

export const recordContract = async (
  requests: readonly PerfRequest[],
  seedDay: number
) => {
  const results = await fetchAll(requests, seedDay)

  await writeBodies(`${CONTRACT_BODIES_DIRECTORY}/recorded`, results)
  await writeFile(
    CONTRACT_LOCK_PATH,
    serializeOnePathPerLine(
      results.map(({ key, entry }) => {
        return [key, entry] as const
      })
    )
  )

  return results.length
}

type VerifyContractParams = {
  requests: readonly PerfRequest[]
  seedDay: number
  label: string
}

export const verifyContract = async ({
  requests,
  seedDay,
  label
}: VerifyContractParams) => {
  const lock = CONTRACT_LOCK_SCHEMA.parse(
    JSON.parse(await readFile(CONTRACT_LOCK_PATH, 'utf8'))
  )
  const results = await fetchAll(requests, seedDay)
  const failedDirectory = `${CONTRACT_BODIES_DIRECTORY}/failed-${label}`
  const failed = results.flatMap((result) => {
    const expected = lock.entries[result.key]

    if (!expected) {
      return [{ ...result, reason: 'not in the lock' }]
    }

    const differences = listDifferences(expected, result.entry)

    return differences.length > 0
      ? [{ ...result, reason: differences.join(', ') }]
      : []
  })
  const askedKeys = new Set(
    results.map(({ key }) => {
      return key
    })
  )
  const missing = Object.keys(lock.entries).filter((key) => {
    return !askedKeys.has(key)
  })

  await writeBodies(failedDirectory, failed)

  return {
    checked: results.length,
    failures: [
      ...failed.map(({ key, reason }) => {
        return `${key}: ${reason} (${failedDirectory}/${toFileName(key)}.txt)`
      }),
      ...missing.map((key) => {
        return `${key}: in the lock, not asked`
      })
    ]
  }
}
