import { expect, test as base } from '@playwright/test'
import { prismaClient } from '~/db/client.server'
import { applyCleanVisitor } from '../scripts/lib/clean-visitor'
import { matchIsLoopbackUrl } from './loopback'
import { SERVER_FUNCTION_URL_PATTERN } from './server-functions'

type E2eWorkerFixtures = {
  prismaClosedOncePerWorker: typeof prismaClient
}

export const test = base.extend<object, E2eWorkerFixtures>({
  context: async ({ context, baseURL }, provide, testInfo) => {
    const requestsLeavingTheMachine: string[] = []

    await context.route(
      (url) => {
        return !matchIsLoopbackUrl(url)
      },
      (route) => {
        const request = route.request()
        requestsLeavingTheMachine.push(`${request.method()} ${request.url()}`)

        return route.abort('blockedbyclient')
      }
    )

    await context.route(SERVER_FUNCTION_URL_PATTERN, (route) => {
      return route.fallback({
        headers: {
          ...route.request().headers(),
          'x-real-ip': `e2e-${testInfo.testId}`
        }
      })
    })

    await applyCleanVisitor({
      context,
      origin: baseURL ?? '',
      isAnalyticsAccepted: true
    })

    const pageErrors: string[] = []

    context.on('weberror', (webError) => {
      const url = webError.page()?.url() ?? ''

      if (baseURL && url.startsWith(baseURL)) {
        pageErrors.push(webError.error().message)
      }
    })

    await provide(context)

    expect(pageErrors, 'uncaught errors on our own pages').toStrictEqual([])
    expect(
      requestsLeavingTheMachine,
      'requests that leave the machine: point them at an e2e emulator'
    ).toStrictEqual([])
  },
  prismaClosedOncePerWorker: [
    async ({}, provide) => {
      await provide(prismaClient)
      await prismaClient.$disconnect()
    },
    { scope: 'worker', auto: true }
  ]
})
