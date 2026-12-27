import { type APIRequestContext, expect } from '@playwright/test'
import { BUNNY_STATUS } from '~/constants/bunny'
import { HTTP_STATUS } from '~/constants/http'
import { prismaClient } from '~/db/client.server'
import { MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'

const ARCHIVED_MEME_ID = 'e2e-meme-to-archive'
const PUBLIC_PATHS = [
  `/memes/${ARCHIVED_MEME_ID}`,
  `/en/memes/${ARCHIVED_MEME_ID}`,
  `/embed/${ARCHIVED_MEME_ID}`,
  `/en/embed/${ARCHIVED_MEME_ID}`,
  `/memes/${ARCHIVED_MEME_ID}.md`,
  `/en/memes/${ARCHIVED_MEME_ID}.md`
] as const satisfies readonly string[]

const createPublishedMeme = async () => {
  await prismaClient.meme.create({
    data: {
      id: ARCHIVED_MEME_ID,
      title: 'E2E Archive',
      contentLocale: MemeContentLocale.UNIVERSAL,
      status: MemeStatus.PUBLISHED,
      publishedAt: new Date(),
      video: {
        create: {
          bunnyId: ARCHIVED_MEME_ID,
          duration: 1,
          bunnyStatus: BUNNY_STATUS.RESOLUTION_FINISHED
        }
      }
    }
  })
}

const requestStatuses = (request: APIRequestContext) => {
  return Promise.all(
    PUBLIC_PATHS.map(async (path) => {
      const response = await request.get(path)

      return response.status()
    })
  )
}

test.describe('the Creator', { lock: '-exclusive-' }, () => {
  test.use({ storageState: resolveStorageStatePath('creator') })

  test('takes a Meme off the site at once, in both languages', async ({
    page,
    request
  }) => {
    await createPublishedMeme()
    expect(await requestStatuses(request)).toStrictEqual(
      PUBLIC_PATHS.map(() => {
        return HTTP_STATUS.OK
      })
    )

    await page.goto(`/admin/library/${ARCHIVED_MEME_ID}`)
    await page.getByRole('button', { name: 'Retirer du site' }).click()
    await expect(
      page.getByText('Retiré du site', { exact: true })
    ).toBeVisible()

    expect(await requestStatuses(request)).toStrictEqual(
      PUBLIC_PATHS.map(() => {
        return HTTP_STATUS.NOT_FOUND
      })
    )
  })
})
