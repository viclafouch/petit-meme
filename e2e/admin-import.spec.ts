import { expect, type Page } from '@playwright/test'
import { prismaClient } from '~/db/client.server'
import {
  MemeContentLocale,
  MemeProposalStatus,
  MemeProposalUrlType,
  MemeStatus
} from '~/db/generated/prisma/enums'
import { X_PAYMENT_ACTION } from '~/server/admin/audit/audit.server'
import { E2E_ROLES } from './constants'
import {
  E2E_QUOTED_TWEET_URL,
  E2E_TWEETS,
  E2E_TWEETS_URL_PREFIX
} from './emulators/x-posts'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'
import { holdServerFunctionCall } from './server-functions'

const OBJECTS_FOR_FIVE_DOLLARS = 1000
const PROPOSAL_TITLE = 'E2E proposition de plusieurs vidéos'

const getImportDialog = (page: Page) => {
  return page.getByRole('dialog', { name: 'Importer un Meme' })
}

type VideoLabel = 'Vidéo 1' | 'Vidéo 2' | 'Vidéo 3'

const getVideo = (page: Page, name: VideoLabel) => {
  return page.getByRole('checkbox', { name })
}

const openImport = async (page: Page) => {
  await page.goto('/admin/library')
  await repeatUntilVisible(() => {
    return page.getByRole('button', { name: 'Ajouter un mème' }).click()
  }, getImportDialog(page))
}

const findVideos = async (page: Page, tweetUrl: string) => {
  await getImportDialog(page).getByLabel('Lien du tweet').fill(tweetUrl)
  await page.getByRole('button', { name: 'Voir les vidéos' }).click()
}

const listImportedTweetUrls = async (tweetUrl: string) => {
  const memes = await prismaClient.meme.findMany({
    where: { tweetUrl: { startsWith: tweetUrl }, status: MemeStatus.PENDING },
    select: { tweetUrl: true },
    orderBy: { tweetUrl: 'asc' }
  })

  return memes.map((meme) => {
    return meme.tweetUrl
  })
}

test.describe('the Creator', () => {
  test.use({ storageState: resolveStorageStatePath('creator') })

  test.beforeEach(async () => {
    await prismaClient.meme.deleteMany({
      where: { tweetUrl: { startsWith: E2E_TWEETS_URL_PREFIX } }
    })
    await prismaClient.memeProposal.deleteMany({
      where: { url: { startsWith: E2E_TWEETS_URL_PREFIX } }
    })
  })

  test('chooses among the videos of a tweet, none being chosen in advance', async ({
    page
  }) => {
    await openImport(page)
    await findVideos(page, E2E_TWEETS.photoAndVideos)

    await expect(getVideo(page, 'Vidéo 3')).toBeVisible()
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Importer' })).toBeDisabled()

    await getVideo(page, 'Vidéo 1').click()
    await getVideo(page, 'Vidéo 3').click()
    await page.getByRole('button', { name: 'Importer 2 vidéos' }).click()

    await expect(page).toHaveURL(/status=PENDING/u)
    expect(
      await listImportedTweetUrls(E2E_TWEETS.photoAndVideos)
    ).toStrictEqual([
      `${E2E_TWEETS.photoAndVideos}/video/2`,
      `${E2E_TWEETS.photoAndVideos}/video/4`
    ])
  })

  test('sees which video of a tweet is already in the library', async ({
    page
  }) => {
    await prismaClient.meme.create({
      data: {
        title: 'E2E déjà importé',
        tweetUrl: `${E2E_TWEETS.partlyImported}/video/2`,
        status: MemeStatus.PENDING,
        video: { create: { bunnyId: crypto.randomUUID(), duration: 1 } }
      }
    })
    await openImport(page)
    await findVideos(page, E2E_TWEETS.partlyImported)

    await expect(getVideo(page, 'Vidéo 1')).toBeEnabled()
    await expect(getVideo(page, 'Vidéo 2')).toBeDisabled()
    await expect(page.getByRole('link', { name: 'Déjà importée' })).toHaveCount(
      1
    )
  })

  test('opens the Meme of a tweet with one video, chosen in advance', async ({
    page
  }) => {
    await openImport(page)
    await findVideos(page, E2E_TWEETS.oneVideo)
    await page.getByRole('button', { name: 'Importer 1 vidéo' }).click()

    await expect(page).toHaveURL(/\/admin\/library\/[a-z0-9]+$/u)
    expect(await listImportedTweetUrls(E2E_TWEETS.oneVideo)).toStrictEqual([
      E2E_TWEETS.oneVideo
    ])
  })

  test('sees the videos as soon as a link is pasted', async ({
    page,
    context
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openImport(page)
    await page.evaluate((link) => {
      return navigator.clipboard.writeText(` ${link}?s=20 `)
    }, E2E_TWEETS.photoAndVideos)
    await getImportDialog(page).getByLabel('Lien du tweet').focus()
    await page.keyboard.press('ControlOrMeta+v')

    await expect(getVideo(page, 'Vidéo 1')).toBeVisible()
  })

  test('cannot change the link while the videos go in', async ({ page }) => {
    await openImport(page)
    await findVideos(page, E2E_TWEETS.partlyImported)
    await getVideo(page, 'Vidéo 1').click()
    await holdServerFunctionCall(page, () => {
      return page.getByRole('button', { name: 'Importer 1 vidéo' }).click()
    })

    await expect(
      page.getByRole('button', { name: 'Changer de lien' })
    ).toBeDisabled()
  })

  test('takes the video of the tweet a tweet quotes', async ({ page }) => {
    await openImport(page)
    await findVideos(page, E2E_TWEETS.quote)

    await expect(page.getByText('Tweet cité')).toBeVisible()
    await page.getByRole('button', { name: 'Importer 1 vidéo' }).click()

    await expect(page).toHaveURL(/\/admin\/library\/[a-z0-9]+$/u)
    expect(await listImportedTweetUrls(E2E_QUOTED_TWEET_URL)).toStrictEqual([
      E2E_QUOTED_TWEET_URL
    ])
  })

  test('keeps what went in when another video of the tweet is too large', async ({
    page
  }) => {
    await openImport(page)
    await findVideos(page, E2E_TWEETS.oneTooLarge)
    await page.getByRole('button', { name: 'Tout choisir' }).click()
    await page.getByRole('button', { name: 'Importer 2 vidéos' }).click()

    await expect(page.getByRole('alert')).toContainText('1 sur 2 importée')
    await expect(page.getByRole('alert')).toContainText('Vidéo 2')
    await expect(getVideo(page, 'Vidéo 1')).toBeDisabled()
    expect(await listImportedTweetUrls(E2E_TWEETS.oneTooLarge)).toStrictEqual([
      `${E2E_TWEETS.oneTooLarge}/video/1`
    ])
  })

  test('is told why a tweet gives nothing, and can try another link', async ({
    page
  }) => {
    await openImport(page)
    await findVideos(page, E2E_TWEETS.photoOnly)
    await expect(page.getByRole('alert')).toContainText('Aucune vidéo')

    await findVideos(page, E2E_TWEETS.deleted)
    await expect(page.getByRole('alert')).toContainText('supprimé')
  })

  test('approves a proposal with the video that was meant', async ({
    page
  }) => {
    const proposal = await prismaClient.memeProposal.create({
      data: {
        userId: E2E_ROLES.creator.id,
        title: PROPOSAL_TITLE,
        url: E2E_TWEETS.proposed,
        urlType: MemeProposalUrlType.TWEET,
        contentLocale: MemeContentLocale.FR
      }
    })
    const approveItem = page.getByRole('menuitem', { name: 'Approuver' })

    await page.goto('/admin/proposals')
    await repeatUntilVisible(() => {
      return page
        .getByRole('row', { name: PROPOSAL_TITLE })
        .getByRole('button', { name: 'Actions' })
        .click()
    }, approveItem)
    await approveItem.click()
    await getVideo(page, 'Vidéo 2').click()
    await page.getByRole('button', { name: 'Importer 1 vidéo' }).click()

    await expect(page).toHaveURL(/\/admin\/library\/[a-z0-9]+$/u)
    const settled = await prismaClient.memeProposal.findUniqueOrThrow({
      where: { id: proposal.id },
      select: { status: true, meme: { select: { tweetUrl: true } } }
    })
    expect(settled).toStrictEqual({
      status: MemeProposalStatus.APPROVED,
      meme: { tweetUrl: `${E2E_TWEETS.proposed}/video/2` }
    })
  })

  test('downloads the chosen videos without importing them', async ({
    page
  }) => {
    await page.goto('/admin/downloader')
    await repeatUntilVisible(
      async () => {
        await page.getByLabel('Lien du tweet').fill(E2E_TWEETS.proposed)
        await page.getByRole('button', { name: 'Voir les vidéos' }).click()
      },
      getVideo(page, 'Vidéo 1')
    )
    await getVideo(page, 'Vidéo 1').click()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Télécharger 1 vidéo' }).click()
    ])

    expect(download.suggestedFilename()).toBe('9006-1.mp4')
  })
})

test.describe(
  'the Creator, once the X budget is spent',
  { lock: '-exclusive-' },
  () => {
    test.use({ storageState: resolveStorageStatePath('creator') })

    test('reads no other tweet this month', async ({ page }) => {
      const { id } = await prismaClient.adminAuditLog.create({
        data: {
          action: X_PAYMENT_ACTION,
          actingAdminId: E2E_ROLES.creator.id,
          targetId: E2E_TWEETS.neverRead,
          targetType: 'tweet',
          metadata: { objects: OBJECTS_FOR_FIVE_DOLLARS }
        }
      })
      await openImport(page)
      await findVideos(page, E2E_TWEETS.neverRead)

      await expect(page.getByRole('alert')).toContainText('budget X du mois')
      await prismaClient.adminAuditLog.delete({ where: { id } })
    })
  }
)
