import { UNCACHED_CDN_HEADERS } from '~/constants/http'
import type { HttpStatus } from '~/server/http/http.server'

export const buildUncachedResponse = (status: HttpStatus, message: string) => {
  return new Response(message, { status, headers: UNCACHED_CDN_HEADERS })
}
