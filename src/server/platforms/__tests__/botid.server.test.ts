import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { fetchBotVerdict } from '~/server/platforms/botid.server'

const VERCEL_REQUEST_CONTEXT = Symbol.for('@vercel/request-context')

vi.mock(import('~/env/server.server'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    matchIsDeployed: () => {
      return true
    }
  }
})

describe('fetchBotVerdict', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL_OIDC_TOKEN', 'oidc-token')
    vi.stubGlobal(VERCEL_REQUEST_CONTEXT, {
      get: () => {
        return { headers: {}, mutateResponseHeadersBeforeFlush: vi.fn() }
      }
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('should fail rather than call a requester human when BotID answers an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return Response.json(
          { error: { code: 'ERR_JWT_INVALID' } },
          { status: HTTP_STATUS.UNAUTHORIZED }
        )
      })
    )

    await expect(fetchBotVerdict()).rejects.toThrow(
      'BotID answered without a verdict'
    )
  })
})
