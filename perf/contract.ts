import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import type { PerfRequest } from './catalogue'
import { replaceRunDependentValues, toComparableBody } from './comparable-body'

export const CONTRACT_LOCK_PATH = 'perf/contract.lock.json'
const CONTRACT_BODIES_DIRECTORY = 'perf/.run/contract'
const CONTRACT_CONCURRENCY = 8
const BODY_FILE_NAME_LENGTH = 24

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
