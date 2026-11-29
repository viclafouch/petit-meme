import type { z } from 'zod'
import { type getCache, waitUntil } from '@vercel/functions'

type RuntimeCache = ReturnType<typeof getCache>

type FetchThroughRuntimeCacheParams<TSchema extends z.ZodType> = {
  cache: RuntimeCache
  key: string
  schema: TSchema
  fetchFresh: () => Promise<z.output<TSchema>>
  options: NonNullable<Parameters<RuntimeCache['set']>[2]>
}

export const fetchThroughRuntimeCache = async <TSchema extends z.ZodType>({
  cache,
  key,
  schema,
  fetchFresh,
  options
}: FetchThroughRuntimeCacheParams<TSchema>) => {
  const cached = schema.safeParse(await cache.get(key))

  if (cached.success) {
    return cached.data
  }

  const fresh = await fetchFresh()

  waitUntil(cache.set(key, fresh, options))

  return fresh
}
