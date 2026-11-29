const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]'])

const NETWORK_PROTOCOLS = new Set(['http:', 'https:', 'ws:', 'wss:'])

export const matchIsLeavingTheMachine = (url: URL) => {
  return (
    NETWORK_PROTOCOLS.has(url.protocol) && !LOOPBACK_HOSTNAMES.has(url.hostname)
  )
}
