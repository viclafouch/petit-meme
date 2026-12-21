import type { AlgoliaClientOptions } from '~/constants/algolia'

const toServiceHost = (origin: string) => {
  const { protocol, hostname, port } = new URL(origin)

  return {
    protocol: protocol === 'http:' ? 'http' : 'https',
    hostname,
    port: port === '' ? undefined : Number(port)
  } as const
}

export const toStripeHostOptions = (origin: string) => {
  const { protocol, hostname, port } = toServiceHost(origin)

  return { protocol, host: hostname, port }
}

const TRIES_PER_REQUEST_LIKE_ALGOLIA = 2

export const withAlgoliaOrigin = (
  options: AlgoliaClientOptions,
  origin?: string
): AlgoliaClientOptions => {
  if (origin === undefined) {
    return options
  }

  const { protocol, hostname, port } = toServiceHost(origin)
  const host = { url: hostname, port, protocol, accept: 'readWrite' } as const

  return {
    ...options,
    hosts: Array.from({ length: TRIES_PER_REQUEST_LIKE_ALGOLIA }, () => {
      return host
    })
  }
}
