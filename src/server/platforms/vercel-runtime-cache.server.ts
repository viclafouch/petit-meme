import { createHash } from 'node:crypto'
import { z } from 'zod'
import { getCache, waitUntil } from '@vercel/functions'
import { SECOND, SECONDS_PER_MINUTE } from '~/constants/time'

type RuntimeCache = ReturnType<typeof getCache>

type RuntimeCacheEntry<TSchema extends z.ZodType> = {
  cache: RuntimeCache
  key: string
  schema: TSchema
  fetchFresh: () => Promise<z.output<TSchema>>
  toOptions: (
    fresh: z.output<TSchema>
  ) => NonNullable<Parameters<RuntimeCache['set']>[2]> | null
  maxLoadMs?: number
}

const hashCacheKey = (key: string) => {
  return createHash('sha256').update(key).digest('hex')
}

export const openRuntimeCache = (namespace: string) => {
  return getCache({ namespace, keyHashFunction: hashCacheKey })
}

const EXPIRED_MARKER = { isExpired: true }
const EXPIRED_MARKER_SCHEMA = z.object({ isExpired: z.literal(true) })

const writeExpiredMarker = (cache: RuntimeCache, key: string) => {
  return cache.set(key, EXPIRED_MARKER, { ttl: SECONDS_PER_MINUTE })
}

const loadForCache = async <TSchema extends z.ZodType>({
  fetchFresh,
  toOptions,
  maxLoadMs = Infinity
}: RuntimeCacheEntry<TSchema>) => {
  const startedAt = Date.now()
  const fresh = await fetchFresh()
  const isLoadedInTime = Date.now() - startedAt <= maxLoadMs

  return { fresh, options: isLoadedInTime ? toOptions(fresh) : null }
}

export const fetchThroughRuntimeCache = async <TSchema extends z.ZodType>(
  entry: RuntimeCacheEntry<TSchema>
) => {
  const cached = entry.schema.safeParse(await entry.cache.get(entry.key))

  if (cached.success) {
    return cached.data
  }

  const { fresh, options } = await loadForCache(entry)

  if (options) {
    waitUntil(entry.cache.set(entry.key, fresh, options))
  }

  return fresh
}

export const refreshRuntimeCache = async <TSchema extends z.ZodType>(
  entry: RuntimeCacheEntry<TSchema>
) => {
  const { fresh, options } = await loadForCache(entry)

  await (options
    ? entry.cache.set(entry.key, fresh, options)
    : writeExpiredMarker(entry.cache, entry.key))
}

export const EXPIRABLE_MAX_LOAD_MS = 2 * SECOND

const MAX_WRITE_MS = SECOND
const LATE_WRITE_WINDOW_MS = EXPIRABLE_MAX_LOAD_MS + MAX_WRITE_MS

const EXPIRY_ATTEMPTS = 3
const EXPIRY_RETRY_DELAY_MS = 200

const wait = (milliseconds: number) => {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds)
  })
}

type ExpireKeysParams = {
  cache: RuntimeCache
  keys: string[]
}

const matchHoldsExpiredMarker = async (cache: RuntimeCache, key: string) => {
  return EXPIRED_MARKER_SCHEMA.safeParse(await cache.get(key)).success
}

const expireKeyUntilReadBack = async (
  cache: RuntimeCache,
  key: string,
  attemptsLeft = EXPIRY_ATTEMPTS
): Promise<boolean> => {
  await writeExpiredMarker(cache, key)

  if (await matchHoldsExpiredMarker(cache, key)) {
    return true
  }

  if (attemptsLeft <= 1) {
    return false
  }

  await wait(EXPIRY_RETRY_DELAY_MS)

  return expireKeyUntilReadBack(cache, key, attemptsLeft - 1)
}

const expireEachKey = async ({ cache, keys }: ExpireKeysParams) => {
  const results = await Promise.all(
    keys.map((key) => {
      return expireKeyUntilReadBack(cache, key)
    })
  )

  return results.every(Boolean)
}

export const expireRuntimeCacheKeys = async (params: ExpireKeysParams) => {
  await expireEachKey(params)
  await wait(LATE_WRITE_WINDOW_MS)

  return expireEachKey(params)
}
