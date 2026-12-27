import { beforeEach, describe, expect, it, vi } from 'vitest'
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

const stubBotIdAnswer = (body: object, status: number) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      return Response.json(body, { status })
    })
  )
}

describe('fetchBotVerdict', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL_OIDC_TOKEN', 'oidc-token')
    vi.stubGlobal(VERCEL_REQUEST_CONTEXT, {
      get: () => {
        return {
          headers: { 'x-is-human': 'client-proof' },
          mutateResponseHeadersBeforeFlush: vi.fn()
        }
      }
    })
  })

  it('should name the bot BotID recognizes', async () => {
    stubBotIdAnswer(
      {
        isBot: true,
        isHuman: false,
        isVerifiedBot: true,
        verifiedBotName: 'chatgpt-operator',
        verifiedBotCategory: 'ai-assistant',
        bypassed: false
      },
      HTTP_STATUS.OK
    )

    await expect(fetchBotVerdict()).resolves.toStrictEqual({
      isBot: true,
      isHuman: false,
      isVerifiedBot: true,
      isBypassed: false,
      verifiedBotName: 'chatgpt-operator',
      verifiedBotCategory: 'ai-assistant'
    })
  })

  it('should fail rather than call a requester human when BotID answers an error', async () => {
    stubBotIdAnswer(
      { error: { code: 'ERR_JWT_INVALID' } },
      HTTP_STATUS.UNAUTHORIZED
    )

    await expect(fetchBotVerdict()).rejects.toThrow(
      'BotID answered without a verdict'
    )
  })
})
