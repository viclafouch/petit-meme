import { http, HttpResponse } from 'msw/http'
import { z } from 'zod'
import type { RawMessageStreamEvent } from '@anthropic-ai/sdk/resources/messages'
import { HTTP_STATUS } from '~/constants/http'
import { E2E_ENV } from '../env'
import type { Emulator } from './emulator'

const MAX_KEYWORDS = 8
const MAX_KEYWORD_LENGTH = 30

const MESSAGES_REQUEST_SCHEMA = z.object({
  model: z.string(),
  max_tokens: z.number().int().positive(),
  stream: z.literal(true),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.union([
          z.string(),
          z.array(z.object({ type: z.string(), text: z.string().optional() }))
        ])
      })
    )
    .min(1)
})

type MessagesRequest = z.infer<typeof MESSAGES_REQUEST_SCHEMA>

const readLastUserText = ({ messages }: MessagesRequest) => {
  const content = messages.at(-1)?.content ?? ''

  if (typeof content === 'string') {
    return content
  }

  return content
    .map((block) => {
      return block.text ?? ''
    })
    .join(' ')
}

const extractKeywords = (body: MessagesRequest) => {
  return readLastUserText(body)
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, MAX_KEYWORDS)
    .map((word) => {
      return word.slice(0, MAX_KEYWORD_LENGTH)
    })
}

const USAGE = {
  cache_creation: null,
  cache_creation_input_tokens: null,
  cache_read_input_tokens: null,
  inference_geo: null,
  input_tokens: 0,
  output_tokens: 0,
  output_tokens_details: null,
  server_tool_use: null,
  service_tier: null,
  speed: null
} as const

const buildStream = (model: string, text: string) => {
  const events = [
    {
      type: 'message_start',
      message: {
        id: `msg_e2e_${crypto.randomUUID()}`,
        type: 'message',
        role: 'assistant',
        model,
        content: [],
        container: null,
        diagnostics: null,
        stop_details: null,
        stop_reason: null,
        stop_sequence: null,
        usage: USAGE
      }
    },
    {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'text', text: '', citations: null }
    },
    {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text }
    },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: {
        container: null,
        stop_details: null,
        stop_reason: 'end_turn',
        stop_sequence: null
      },
      usage: {
        cache_creation_input_tokens: null,
        cache_read_input_tokens: null,
        input_tokens: null,
        output_tokens: 0,
        output_tokens_details: null,
        server_tool_use: null
      }
    },
    { type: 'message_stop' }
  ] satisfies RawMessageStreamEvent[]

  return events
    .map((event) => {
      return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
    })
    .join('')
}

export const buildAnthropicEmulator = (): Emulator => {
  return {
    name: 'Anthropic',
    origin: E2E_ENV.ANTHROPIC_API_ORIGIN,
    handlers: [
      http.post('/v1/messages', async ({ request }) => {
        if (request.headers.get('x-api-key') !== E2E_ENV.ANTHROPIC_API_KEY) {
          return HttpResponse.json(
            {
              type: 'error',
              error: {
                type: 'authentication_error',
                message: 'invalid x-api-key'
              }
            },
            { status: HTTP_STATUS.UNAUTHORIZED }
          )
        }

        const body = MESSAGES_REQUEST_SCHEMA.safeParse(await request.json())

        if (!body.success) {
          return HttpResponse.json(
            {
              type: 'error',
              error: {
                type: 'invalid_request_error',
                message: z.prettifyError(body.error)
              }
            },
            { status: HTTP_STATUS.BAD_REQUEST }
          )
        }

        const text = JSON.stringify({ keywords: extractKeywords(body.data) })

        return new HttpResponse(buildStream(body.data.model, text), {
          headers: { 'Content-Type': 'text/event-stream' }
        })
      })
    ]
  }
}
