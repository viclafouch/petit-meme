import type { AlgoliaClientOptions } from '~/constants/algolia'

export const toServiceHost = (origin: string) => {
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

export const withAlgoliaOrigin = (
  options: AlgoliaClientOptions,
  origin?: string
): AlgoliaClientOptions => {
  if (origin === undefined) {
    return options
  }

  const { protocol, hostname, port } = toServiceHost(origin)

  return {
    ...options,
    hosts: [{ url: hostname, port, protocol, accept: 'readWrite' }]
  }
}
