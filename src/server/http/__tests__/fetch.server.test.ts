import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { buildProxyResponse } from '~/server/http/fetch.server'

const FILE_URL = 'data:application/octet-stream,video-bytes'

const collectGarbage = () => {
  runInNewContext('gc()')
}

const upstreamRegistry = new FinalizationRegistry((onCollected: () => void) => {
  onCollected()
})

const proxyThenForgetUpstream = async (onCollected: () => void) => {
  const upstream = await fetch(FILE_URL)
  upstreamRegistry.register(upstream, onCollected)

  return buildProxyResponse(upstream, { 'Content-Type': 'video/mp4' })
}

describe('buildProxyResponse', () => {
  beforeAll(() => {
    setFlagsFromString('--expose-gc')
  })

  it('should still serve the file once Node has collected the upstream response', async () => {
    const onCollected = vi.fn<() => void>()
    const response = await proxyThenForgetUpstream(onCollected)

    await vi.waitFor(() => {
      collectGarbage()

      expect(onCollected).toHaveBeenCalledTimes(1)
    })

    expect(response.headers.get('Content-Type')).toBe('video/mp4')
    expect(await response.text()).toBe('video-bytes')
  })

  it('should serve an upstream response that carries no body', async () => {
    const response = buildProxyResponse(new Response(null), {})

    expect(await response.text()).toBe('')
  })
})
