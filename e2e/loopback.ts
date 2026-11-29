const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]'])

export const matchIsLoopbackUrl = (url: URL) => {
  return LOOPBACK_HOSTNAMES.has(url.hostname)
}
