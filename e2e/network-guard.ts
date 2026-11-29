import { http, HttpResponse } from 'msw/http'
import { setupServer } from 'msw/node'
import { passthrough } from 'msw/utils/passthrough'
import { matchIsLoopbackUrl } from './loopback.ts'

setupServer(
  http.all('*', ({ request }) => {
    if (matchIsLoopbackUrl(new URL(request.url))) {
      return passthrough()
    }

    console.error(
      `[network guard] ${request.method} ${request.url} leaves the machine, point it at an e2e emulator`
    )

    return HttpResponse.error()
  })
).listen({ onUnhandledFrame: 'bypass' })
