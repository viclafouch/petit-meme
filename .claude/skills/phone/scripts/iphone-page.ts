import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import {
  fetchPages,
  openPageSocket,
  PAGE_VALUE_SCHEMA,
  type PageMessage,
  type PageValue,
  parseMessage,
  readValue
} from './page-connection.ts'
import { settleExpression, takeOutcomeExpression } from './page-state.ts'

export const CDP_HOST = '127.0.0.1:9222'
const EVAL_TIMEOUT_MS = 60_000
const EVAL_POLL_MS = 50
const MILLISECONDS_PER_SECOND = 1000
const SLOT_RANGE = 1_000_000

const SETTLED_SCHEMA = z.string().nullable()
const OUTCOME_SCHEMA = z.object({
  value: PAGE_VALUE_SCHEMA,
  error: z.string().optional()
})

export const listPages = async () => {
  return fetchPages(CDP_HOST)
}

const connectPage = async (urlPart: string) => {
  return openPageSocket({
    listPages,
    urlPart,
    notFoundMessage: `No Safari tab matches "${urlPart}". Open it first with: iphone.ts open <url>`
  })
}

type RuntimeEvaluateParams = {
  socket: WebSocket
  id: number
  expression: string
}

const runtimeEvaluate = async ({
  socket,
  id,
  expression
}: RuntimeEvaluateParams) => {
  const message = await new Promise<PageMessage>((resolve) => {
    const onMessage = (event: MessageEvent) => {
      const answer = parseMessage(event.data)

      if (answer.id === id) {
        socket.removeEventListener('message', onMessage)
        resolve(answer)
      }
    }
    socket.addEventListener('message', onMessage)
    socket.send(
      JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true }
      })
    )
  })

  return readValue(message)
}

type WaitForOutcomeParams = {
  socket: WebSocket
  id: number
  slot: string
  deadline: number
}

const waitForOutcome = async ({
  socket,
  id,
  slot,
  deadline
}: WaitForOutcomeParams): Promise<PageValue> => {
  if (Date.now() >= deadline) {
    throw new Error(
      `Evaluation did not settle within ${EVAL_TIMEOUT_MS / MILLISECONDS_PER_SECOND} s`
    )
  }

  const settled = SETTLED_SCHEMA.parse(
    await runtimeEvaluate({
      socket,
      id,
      expression: takeOutcomeExpression(slot)
    })
  )

  if (settled === 'navigated') {
    throw new Error(
      'The page navigated before the evaluation settled: wait with goto, or evaluate on the new page'
    )
  }

  if (settled !== null) {
    const outcome = OUTCOME_SCHEMA.parse(JSON.parse(settled))

    if (outcome.error) {
      throw new Error(outcome.error)
    }

    return outcome.value
  }

  await sleep(EVAL_POLL_MS)

  return waitForOutcome({ socket, id: id + 1, slot, deadline })
}

export const evaluate = async (urlPart: string, expression: string) => {
  const socket = await connectPage(urlPart)
  const slot = `__phoneEval${Date.now()}${Math.round(Math.random() * SLOT_RANGE)}`

  try {
    await runtimeEvaluate({
      socket,
      id: 1,
      expression: settleExpression(slot, expression)
    })

    return await waitForOutcome({
      socket,
      id: 2,
      slot,
      deadline: Date.now() + EVAL_TIMEOUT_MS
    })
  } finally {
    socket.close()
  }
}

export const startNavigation = async (urlPart: string, expression: string) => {
  const socket = await connectPage(urlPart)
  const value = await runtimeEvaluate({ socket, id: 1, expression })
  socket.close()

  return value
}
