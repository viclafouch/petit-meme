import { http, HttpResponse } from 'msw/http'
import { z } from 'zod'
import type {
  ClickedObjectIDs,
  ClickedObjectIDsAfterSearch,
  ConvertedObjectIDs,
  ConvertedObjectIDsAfterSearch,
  EventsItems,
  EventsResponse,
  InsightsEvents,
  ViewedObjectIDs
} from '@algolia/client-insights'
import { HTTP_STATUS } from '~/constants/http'
import { THIRTY_DAYS_MS } from '~/constants/time'
import { CORS_HEADERS } from '../emulator'
import { readKeyRights } from './api'

const MAX_EVENTS = 1000
const MAX_OBJECT_IDS = 20
const MAX_QUERY_ID_LENGTH = 128
const EVENT_NAME_PATTERN = /^[\x20-\x7E]{1,64}$/u
const USER_TOKEN_PATTERN = /^[\w=/+-]{1,129}$/u
const QUERY_ID_PATTERN = /^(?:[0-9a-f]{32}|message_[!-~]+)$/u

const USER_TOKEN_SCHEMA = z.string().regex(USER_TOKEN_PATTERN)

const OBJECT_IDS_SCHEMA = z.array(z.string().min(1)).min(1).max(MAX_OBJECT_IDS)

const QUERY_ID_SCHEMA = z
  .string()
  .max(MAX_QUERY_ID_LENGTH)
  .regex(QUERY_ID_PATTERN)

const TIMESTAMP_SCHEMA = z.int().refine(
  (timestamp) => {
    return timestamp >= Date.now() - THIRTY_DAYS_MS
  },
  { message: 'The timestamp is older than 30 days' }
)

const EVENT_SHAPE = {
  eventName: z.string().regex(EVENT_NAME_PATTERN),
  index: z.string().min(1),
  objectIDs: OBJECT_IDS_SCHEMA,
  userToken: USER_TOKEN_SCHEMA,
  authenticatedUserToken: USER_TOKEN_SCHEMA.optional(),
  timestamp: TIMESTAMP_SCHEMA.optional()
}

const CLICKED_AFTER_SEARCH_SCHEMA = z
  .strictObject({
    ...EVENT_SHAPE,
    eventType: z.literal('click'),
    queryID: QUERY_ID_SCHEMA,
    positions: z.array(z.int().min(1)).min(1).max(MAX_OBJECT_IDS)
  })
  .refine(
    ({ objectIDs, positions }) => {
      return objectIDs.length === positions.length
    },
    { message: 'Provide one position per objectID' }
  ) satisfies z.ZodType<ClickedObjectIDsAfterSearch>

const CLICKED_SCHEMA = z.strictObject({
  ...EVENT_SHAPE,
  eventType: z.literal('click')
}) satisfies z.ZodType<ClickedObjectIDs>

const CONVERTED_AFTER_SEARCH_SCHEMA = z.strictObject({
  ...EVENT_SHAPE,
  eventType: z.literal('conversion'),
  queryID: QUERY_ID_SCHEMA
}) satisfies z.ZodType<ConvertedObjectIDsAfterSearch>

const CONVERTED_SCHEMA = z.strictObject({
  ...EVENT_SHAPE,
  eventType: z.literal('conversion')
}) satisfies z.ZodType<ConvertedObjectIDs>

const VIEWED_SCHEMA = z.strictObject({
  ...EVENT_SHAPE,
  eventType: z.literal('view')
}) satisfies z.ZodType<ViewedObjectIDs>

const INSIGHTS_EVENTS_SCHEMA = z.strictObject({
  events: z.array(z.unknown()).min(1).max(MAX_EVENTS)
}) satisfies z.ZodType<Record<keyof InsightsEvents, unknown[]>>

const EVENT_KIND_SCHEMA = z.looseObject({
  eventType: z.enum(['click', 'conversion', 'view']),
  queryID: z.unknown().optional()
})

const selectEventSchema = ({
  eventType,
  queryID
}: z.output<typeof EVENT_KIND_SCHEMA>) => {
  const isAfterSearch = queryID !== undefined

  if (eventType === 'view') {
    return VIEWED_SCHEMA
  }

  if (eventType === 'click') {
    return isAfterSearch ? CLICKED_AFTER_SEARCH_SCHEMA : CLICKED_SCHEMA
  }

  return isAfterSearch ? CONVERTED_AFTER_SEARCH_SCHEMA : CONVERTED_SCHEMA
}

type ParsedEvents =
  | { isValid: true; events: EventsItems[] }
  | { isValid: false; message: string }

const parseEvent = (event: unknown, position: number) => {
  const kind = EVENT_KIND_SCHEMA.safeParse(event)
  const parsed = kind.success
    ? selectEventSchema(kind.data).safeParse(event)
    : kind

  return parsed.success
    ? parsed.data
    : `events[${position}]: ${z.prettifyError(parsed.error)}`
}

const answerInsights = (response: EventsResponse) => {
  return HttpResponse.json(response, {
    status: response.status,
    headers: CORS_HEADERS
  })
}

const readEvents = async (request: Request): Promise<ParsedEvents> => {
  const body: unknown = await request.json().catch(() => {
    return null
  })
  const parsedBody = INSIGHTS_EVENTS_SCHEMA.safeParse(body)

  if (!parsedBody.success) {
    return { isValid: false, message: z.prettifyError(parsedBody.error) }
  }

  const events = parsedBody.data.events.map(parseEvent)
  const message = events.find((event) => {
    return typeof event === 'string'
  })

  if (message !== undefined) {
    return { isValid: false, message }
  }

  return {
    isValid: true,
    events: events.filter((event) => {
      return typeof event !== 'string'
    })
  }
}

export type ReceivedEvent = EventsItems & { receivedAt: number }

export const buildInsightsHandler = (receivedEvents: ReceivedEvent[]) => {
  return http.post('/1/events', async ({ request }) => {
    if (!readKeyRights(request)?.includes('events')) {
      return answerInsights({
        status: HTTP_STATUS.UNAUTHORIZED,
        message: 'Invalid credentials'
      })
    }

    const parsed = await readEvents(request)

    if (!parsed.isValid) {
      return answerInsights({
        status: HTTP_STATUS.UNPROCESSABLE_CONTENT,
        message: parsed.message
      })
    }

    const receivedAt = Date.now()

    for (const event of parsed.events) {
      receivedEvents.push({ ...event, receivedAt })
    }

    return answerInsights({ status: HTTP_STATUS.OK, message: 'OK' })
  })
}
