import { createServer, connect, type Socket } from 'node:net'

type LatencyProxyParams = {
  listenPort: number
  target: { host: string; port: number }
  oneWayDelayMs: number
}

const forwardEachChunkAfterDelay = (
  from: Socket,
  to: Socket,
  oneWayDelayMs: number
) => {
  let lastDeliveryAt = 0

  from.on('data', (chunk) => {
    const deliveryAt = Math.max(Date.now() + oneWayDelayMs, lastDeliveryAt)
    lastDeliveryAt = deliveryAt

    setTimeout(() => {
      if (!to.destroyed) {
        to.write(chunk)
      }
    }, deliveryAt - Date.now())
  })
  from.on('end', () => {
    setTimeout(
      () => {
        to.end()
      },
      Math.max(lastDeliveryAt - Date.now(), 0) + 1
    )
  })
  from.on('error', () => {
    to.destroy()
  })
}

export const startLatencyProxy = async ({
  listenPort,
  target,
  oneWayDelayMs
}: LatencyProxyParams) => {
  const server = createServer((client) => {
    client.setNoDelay(true)
    const upstream = connect(target, () => {
      upstream.setNoDelay(true)
    })

    forwardEachChunkAfterDelay(client, upstream, oneWayDelayMs)
    forwardEachChunkAfterDelay(upstream, client, oneWayDelayMs)
  })

  await new Promise<void>((resolve) => {
    server.listen(listenPort, target.host, resolve)
  })

  return server
}
