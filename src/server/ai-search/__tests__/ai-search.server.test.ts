import { Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { createAnthropicChatWithClient } from '@tanstack/ai-anthropic'
import { AI_SEARCH_MODEL } from '~/constants/ai-search'
import { requestSearchKeywords } from '~/server/ai-search/ai-search.server'

const UNSUPPORTED_SCHEMA_KEYWORDS = [
  'minLength',
  'maxLength',
  'maxItems',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf'
]

const findUnsupportedSchemaKeywords = (value: unknown): string[] => {
  if (typeof value !== 'object' || value === null) {
    return []
  }

  return Object.entries(value).flatMap(([key, child]) => {
    const isUnsupportedKeyword =
      UNSUPPORTED_SCHEMA_KEYWORDS.includes(key) ||
      (key === 'minItems' && typeof child === 'number' && child > 1)

    return [
      ...(isUnsupportedKeyword ? [key] : []),
      ...findUnsupportedSchemaKeywords(child)
    ]
  })
}

const KEYWORDS_ANSWER = [
  {
    type: 'content_block_start',
    index: 0,
    content_block: { type: 'text', text: '' }
  },
  {
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text: '{"keywords":["chat"]}' }
  },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: {} },
  { type: 'message_stop' }
]

type SearchWithAnthropicParams = {
  create: (request: unknown) => Promise<Readable>
  prompt: string
}

const searchWithAnthropic = ({ create, prompt }: SearchWithAnthropicParams) => {
  return requestSearchKeywords({
    adapter: createAnthropicChatWithClient(AI_SEARCH_MODEL, {
      beta: { messages: { create } }
    }),
    prompt,
    locale: 'fr',
    abortController: new AbortController()
  })
}

const captureAnthropicRequest = async (prompt: string) => {
  const create = vi.fn<(request: unknown) => Promise<Readable>>(async () => {
    return Readable.from(KEYWORDS_ANSWER)
  })

  await searchWithAnthropic({ create, prompt })

  return create.mock.lastCall?.[0]
}

describe('requestSearchKeywords', () => {
  it('should ask the AiSearch model for a native structured output without thinking', async () => {
    const sentRequest = await captureAnthropicRequest('un chat qui dort')

    expect(sentRequest).toMatchObject({
      model: 'claude-haiku-5-5',
      thinking: { type: 'disabled' },
      max_tokens: 256,
      output_config: { format: { type: 'json_schema' } }
    })
  })

  it('should send a schema free of the keywords Anthropic rejects', async () => {
    const sentRequest = await captureAnthropicRequest('un chat qui dort')

    expect(findUnsupportedSchemaKeywords(sentRequest)).toStrictEqual([])
  })

  it('should hand a failure of Anthropic to its caller, and print nothing itself', async () => {
    const create = vi
      .fn<(request: unknown) => Promise<Readable>>()
      .mockRejectedValue(new Error('Overloaded'))

    await expect(
      searchWithAnthropic({ create, prompt: 'chat' })
    ).rejects.toThrow('Overloaded')
  })
})
