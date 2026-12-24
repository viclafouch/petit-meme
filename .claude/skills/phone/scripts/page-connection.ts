import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'

const FIND_PAGE_ATTEMPTS = 20
const FIND_PAGE_POLL_MS = 500

const TARGETS_SCHEMA = z.array(
  z.object({
    id: z.string(),
    type: z.string(),
    url: z.string(),
    webSocketDebuggerUrl: z.string().nullish()
  })
)

export const PAGE_VALUE_SCHEMA = z.json().optional()

export type PageValue = z.infer<typeof PAGE_VALUE_SCHEMA>

const MESSAGE_SCHEMA = z.object({
  id: z.number().nullish(),
  result: z
    .object({
      result: z.object({ value: PAGE_VALUE_SCHEMA }).nullish(),
      exceptionDetails: z
        .object({
          exception: z.object({ description: z.string().nullish() }).nullish()
        })
        .nullish()
    })
    .nullish()
})

export type PageMessage = z.infer<typeof MESSAGE_SCHEMA>

export const parseMessage = (data: unknown) => {
  return MESSAGE_SCHEMA.parse(JSON.parse(z.string().parse(data)))
}

export const readValue = (message: PageMessage) => {
  const { exceptionDetails, result } = message.result ?? {}

  if (exceptionDetails) {
    throw new Error(
      exceptionDetails.exception?.description ?? 'Evaluation failed'
    )
  }

  return result?.value
}

export const fetchPages = async (host: string) => {
  const response = await fetch(`http://${host}/json/list`)
  const targets = TARGETS_SCHEMA.parse(await response.json())

  return targets.flatMap(({ id, type, url, webSocketDebuggerUrl }) => {
    const socketUrl = webSocketDebuggerUrl ?? `ws://${host}/devtools/page/${id}`

    return type === 'page' ? [{ url, socketUrl }] : []
  })
}

type Page = Awaited<ReturnType<typeof fetchPages>>[number]

type FindPageParams = {
  listPages: () => Promise<Page[]>
  urlPart: string
  notFoundMessage: string
  attemptsLeft?: number
}

const findPage = async ({
  listPages,
  urlPart,
  notFoundMessage,
  attemptsLeft = FIND_PAGE_ATTEMPTS
}: FindPageParams): Promise<Page> => {
  if (attemptsLeft === 0) {
    throw new Error(notFoundMessage)
  }

  const pages = await listPages()
  const page = pages.find((target) => {
    return target.url.includes(urlPart)
  })

  if (page) {
    return page
  }

  await sleep(FIND_PAGE_POLL_MS)

  return findPage({
    listPages,
    urlPart,
    notFoundMessage,
    attemptsLeft: attemptsLeft - 1
  })
}

export const openPageSocket = async (
  params: Omit<FindPageParams, 'attemptsLeft'>
) => {
  const page = await findPage(params)
  const socket = new WebSocket(page.socketUrl)

  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })

  return socket
}
