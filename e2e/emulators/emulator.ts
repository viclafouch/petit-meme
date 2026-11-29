import { once } from 'node:events'
import type { AnyHandler } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { createServer } from '@msw/serve'
import { HTTP_STATUS } from '~/constants/http'

export const OUTSIDE_SERVICES_READY = 'e2e outside services ready'

export type Emulator = {
  name: string
  origin: string
  handlers: readonly AnyHandler[]
}

const answerUnknownCall = (name: string) => {
  return http.all('*', ({ request }) => {
    const { pathname } = new URL(request.url)
    const message = `The ${name} emulator does not answer ${request.method} ${pathname}: add it to e2e/emulators, shaped like the real API`
    console.error(`[emulator] ${message}`)

    return HttpResponse.json(
      { error: message },
      { status: HTTP_STATUS.NOT_IMPLEMENTED }
    )
  })
}

export const startEmulator = async (emulator: Emulator) => {
  const { hostname, port } = new URL(emulator.origin)
  const server = createServer(
    ...emulator.handlers,
    answerUnknownCall(emulator.name)
  )
  server.listen(Number(port), hostname)
  await once(server, 'listening')

  return server
}

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range',
  'Access-Control-Max-Age': '86400'
} as const

export const answerPreflight = http.options('*', () => {
  return new HttpResponse(null, {
    status: HTTP_STATUS.NO_CONTENT,
    headers: CORS_HEADERS
  })
})

const BYTE_RANGE = /^bytes=(?<start>\d*)-(?<end>\d*)$/u

type ServeBytesParams = {
  request: Request
  bytes: Uint8Array
  contentType: string
  headers?: Record<string, string>
}

export const serveBytes = ({
  request,
  bytes,
  contentType,
  headers = {}
}: ServeBytesParams) => {
  const baseHeaders = {
    ...headers,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes'
  }
  const range = BYTE_RANGE.exec(request.headers.get('Range') ?? '')?.groups
  const isHead = request.method === 'HEAD'

  if (range === undefined) {
    return new HttpResponse(isHead ? null : bytes, {
      status: HTTP_STATUS.OK,
      headers: { ...baseHeaders, 'Content-Length': String(bytes.length) }
    })
  }

  const lastByte = bytes.length - 1
  const start =
    range.start === ''
      ? Math.max(bytes.length - Number(range.end), 0)
      : Number(range.start)
  const end =
    range.start === '' || range.end === ''
      ? lastByte
      : Math.min(Number(range.end), lastByte)

  if (start > end) {
    return new HttpResponse(null, {
      status: HTTP_STATUS.RANGE_NOT_SATISFIABLE,
      headers: { ...baseHeaders, 'Content-Range': `bytes */${bytes.length}` }
    })
  }

  const slice = bytes.subarray(start, end + 1)

  return new HttpResponse(isHead ? null : slice, {
    status: HTTP_STATUS.PARTIAL_CONTENT,
    headers: {
      ...baseHeaders,
      'Content-Length': String(slice.length),
      'Content-Range': `bytes ${start}-${end}/${bytes.length}`
    }
  })
}
