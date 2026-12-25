import { type APIRequestContext, expect, test } from '@playwright/test'
import { getTunnelPath } from '@sentry/tanstackstart-react'
import { HTTP_STATUS } from '~/constants/http'
import { getStripeClient } from '~/server/platforms/stripe.server'
import {
  readStripePriceContract,
  readWelcomeCouponContract
} from '../scripts/lib/stripe-price-contract'
import vercelConfig from '../vercel.json' with { type: 'json' }
import {
  E2E_BASE_URL,
  E2E_BUNNY_ORIGIN,
  E2E_ENV,
  E2E_STRIPE_PRICE_IDS
} from './env'

const CHILD_SITEMAPS = [
  '/sitemap-static.xml',
  '/sitemap-categories.xml',
  '/sitemap-memes.xml'
] as const satisfies readonly `/${string}.xml`[]

const FOREIGN_SENTRY_ENVELOPE = [
  { dsn: 'https://foreign@o0.ingest.sentry.io/0' },
  { type: 'client_report' },
  {}
]
  .map((line) => {
    return JSON.stringify(line)
  })
  .join('\n')

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>'
const LOC_PATTERN = /<loc>([^<]+)<\/loc>/gu

const readLocations = (body: string) => {
  return [...body.matchAll(LOC_PATTERN)].map((match) => {
    return match[1] ?? ''
  })
}

const requestXml = async (request: APIRequestContext, pathname: string) => {
  const response = await request.get(pathname)

  expect(response.status()).toBe(HTTP_STATUS.OK)
  expect(response.headers()['content-type']).toContain('xml')

  const body = await response.text()

  expect(body.startsWith(XML_DECLARATION)).toBe(true)

  return body
}

test.describe('the HTTP contracts', () => {
  test('the sitemap index points at its three children', async ({
    request
  }) => {
    const body = await requestXml(request, '/sitemap.xml')
    expect(readLocations(body)).toStrictEqual(
      CHILD_SITEMAPS.map((pathname) => {
        return `${E2E_BASE_URL}${pathname}`
      })
    )
  })

  for (const pathname of CHILD_SITEMAPS) {
    test(`${pathname} only lists pages of ours`, async ({ request }) => {
      const response = await request.get(pathname)
      const locations = readLocations(await response.text())

      expect(locations.length).toBeGreaterThan(0)

      for (const location of locations) {
        expect(location.startsWith(E2E_BASE_URL)).toBe(true)
        expect(location).not.toContain(E2E_BUNNY_ORIGIN)
      }
    })
  }

  test('the Sentry tunnel answers and refuses the events of another project', async ({
    request
  }) => {
    const response = await request.post(
      getTunnelPath(E2E_ENV.VITE_SENTRY_DSN) ?? '',
      {
        data: FOREIGN_SENTRY_ENVELOPE,
        headers: { 'Content-Type': 'application/x-sentry-envelope' }
      }
    )

    expect(response.status()).toBe(HTTP_STATUS.FORBIDDEN)
    expect(await response.text()).toBe('DSN not allowed')
  })

  test('the manifest is JSON and starts on the library', async ({
    request
  }) => {
    const response = await request.get('/manifest.json')

    expect(response.status()).toBe(HTTP_STATUS.OK)
    expect(await response.json()).toMatchObject({
      start_url: expect.stringContaining('/memes')
    })
  })

  for (const { path } of Object.values(vercelConfig.schedules)) {
    test(`${path} refuses a call without the cron secret`, async ({
      request
    }) => {
      const response = await request.get(path)

      expect(response.status()).toBe(HTTP_STATUS.UNAUTHORIZED)
    })
  }
})

test.describe('the Stripe price contract', () => {
  test('the Stripe prices match the catalog', async () => {
    const results = await readStripePriceContract(
      getStripeClient(),
      E2E_STRIPE_PRICE_IDS
    )

    for (const { expected, actual } of results) {
      expect(actual).toStrictEqual(expected)
    }
  })

  test('the welcome coupon takes the first month down to its price', async () => {
    const { expected, actual } =
      await readWelcomeCouponContract(getStripeClient())

    expect(actual).toStrictEqual(expected)
  })
})
