import { expect, type Request, test as base } from '@playwright/test'
import { prismaClient } from '~/db/client.server'
import { applyCleanVisitor } from '../scripts/lib/clean-visitor'
import { matchIsLeavingTheMachine } from './loopback'
import { SERVER_FUNCTION_URL_PATTERN } from './server-functions'

type E2eWorkerFixtures = {
  prismaClosedOncePerWorker: typeof prismaClient
}

export const test = base.extend<object, E2eWorkerFixtures>({
  context: async ({ context, baseURL }, provide, testInfo) => {
    const requestsLeavingTheMachine: string[] = []

    await context.route(matchIsLeavingTheMachine, (route) => {
      const request = route.request()
      requestsLeavingTheMachine.push(`${request.method()} ${request.url()}`)

      return route.abort('blockedbyclient')
    })

    const routedServerFunctionCalls = new WeakSet<Request>()
    const serverFunctionCallsMissingTheirIp: string[] = []

    context.on('requestfinished', (request) => {
      if (
        SERVER_FUNCTION_URL_PATTERN.test(request.url()) &&
        !routedServerFunctionCalls.has(request)
      ) {
        serverFunctionCallsMissingTheirIp.push(request.url())
      }
    })

    await context.route(SERVER_FUNCTION_URL_PATTERN, (route) => {
      routedServerFunctionCalls.add(route.request())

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
      serverFunctionCallsMissingTheirIp,
      'server function calls that skipped the routing, and its per-test IP'
    ).toStrictEqual([])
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
