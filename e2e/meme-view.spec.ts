import { expect } from '@playwright/test'
import { HTTP_STATUS } from '~/constants/http'
import { prismaClient } from '~/db/client.server'
import { ActivityEventType } from '~/db/generated/prisma/enums'
import { E2E_NAMED_MEMES } from './content'
import { test } from './fixtures'
import {
  matchIsServerFunctionRequest,
  readServerFunctionCall,
  sendServerFunctionCallsAtOnce
} from './server-functions'

const WATCHED_MEME = E2E_NAMED_MEMES.mostViewed

const META_CRAWLER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))'
const FACEBOOK_APP_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/540.0.0.0]'

test.describe('a view', () => {
  test.use({ userAgent: META_CRAWLER_USER_AGENT })

  test("counts for a person, and not for Meta's crawler watching the same Meme", async ({
    page
  }, testInfo) => {
    const clientIp = `e2e-${testInfo.testId}`
    const crawlerView = page.waitForResponse((response) => {
      const request = response.request()

      return (
        matchIsServerFunctionRequest(request) &&
        (request.postData() ?? '').includes('watchMs')
      )
    })

    await page.goto(`/memes/${WATCHED_MEME.id}`)

    const crawlerResponse = await crawlerView

    expect(crawlerResponse.status()).toBe(HTTP_STATUS.OK)

    const call = readServerFunctionCall(crawlerResponse.request())
    const statuses = await sendServerFunctionCallsAtOnce({
      page,
      call: {
        ...call,
        headers: { ...call.headers, 'user-agent': FACEBOOK_APP_USER_AGENT }
      },
      bodies: [call.body],
      clientIp
    })

    expect(statuses).toStrictEqual([HTTP_STATUS.OK])
    await expect
      .poll(() => {
        return prismaClient.activityEvent.findMany({
          where: { type: ActivityEventType.VIEW, ipAddress: clientIp },
          select: { memeId: true, userAgent: true }
        })
      })
      .toStrictEqual([
        { memeId: WATCHED_MEME.id, userAgent: FACEBOOK_APP_USER_AGENT }
      ])
  })
})
