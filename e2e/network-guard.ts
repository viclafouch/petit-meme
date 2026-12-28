import { http, HttpResponse } from 'msw/http'
import { setupServer } from 'msw/node'
import { passthrough } from 'msw/utils/passthrough'
import { SOCIAL_PROVIDER_HANDLERS } from './emulators/social.ts'
import { X_POST_HANDLERS } from './emulators/x-posts.ts'
import { matchIsLeavingTheMachine } from './loopback.ts'

setupServer(
  ...SOCIAL_PROVIDER_HANDLERS,
  ...X_POST_HANDLERS,
  // oxlint-disable-next-line playwright/missing-playwright-await -- all() declares an MSW handler, the rule takes it for the all() of a locator
  http.all('*', ({ request }) => {
    if (!matchIsLeavingTheMachine(new URL(request.url))) {
      return passthrough()
    }

    console.error(
      `[network guard] ${request.method} ${request.url} leaves the machine, point it at an e2e emulator`
    )

    return HttpResponse.error()
  })
).listen({ onUnhandledFrame: 'bypass' })
