import { createHash } from 'node:crypto'
import type { z } from 'zod'
import { getCache, getEnv } from '@vercel/functions'
import { ONE_DAY_IN_SECONDS } from '~/constants/time'
import { fetchThroughRuntimeCache } from '~/server/platforms/vercel-runtime-cache.server'

const ALGOLIA_CACHE_TAG = 'algolia'

const ALGOLIA_CACHE_TTL = ONE_DAY_IN_SECONDS

const hashAlgoliaCacheKey = (key: string) => {
  return createHash('sha256').update(key).digest('hex')
}

const getAlgoliaRuntimeCache = () => {
  const { VERCEL_DEPLOYMENT_ID = 'local' } = getEnv()

  return getCache({
    namespace: `algolia-${VERCEL_DEPLOYMENT_ID}`,
    keyHashFunction: hashAlgoliaCacheKey
  })
}

export const invalidateAlgoliaCache = () => {
  return getAlgoliaRuntimeCache().expireTag(ALGOLIA_CACHE_TAG)
}

type CreateAlgoliaCacheParams<TParams, TSchema extends z.ZodType> = {
  schema: TSchema
  fetchFresh: (params: TParams) => Promise<z.output<TSchema>>
  ttl?: number
}

type ReadAlgoliaCacheParams<TParams> = {
  key: string
  params: TParams
}

export const createAlgoliaCache = <TParams, TSchema extends z.ZodType>({
  schema,
  fetchFresh,
  ttl = ALGOLIA_CACHE_TTL
}: CreateAlgoliaCacheParams<TParams, TSchema>) => {
  const pendingRequests = new Map<string, Promise<z.output<TSchema>>>()

  const readThrough = ({ key, params }: ReadAlgoliaCacheParams<TParams>) => {
    return fetchThroughRuntimeCache({
      cache: getAlgoliaRuntimeCache(),
      key,
      schema,
      fetchFresh: () => {
        return fetchFresh(params)
      },
      options: { ttl, tags: [ALGOLIA_CACHE_TAG] }
    })
  }

  const readAndRelease = async (
    readParams: ReadAlgoliaCacheParams<TParams>
  ) => {
    try {
      return await readThrough(readParams)
    } finally {
      pendingRequests.delete(readParams.key)
    }
  }

  return (readParams: ReadAlgoliaCacheParams<TParams>) => {
    const pending = pendingRequests.get(readParams.key)

    if (pending) {
      return pending
    }

    const request = readAndRelease(readParams)

    pendingRequests.set(readParams.key, request)

    return request
  }
}
