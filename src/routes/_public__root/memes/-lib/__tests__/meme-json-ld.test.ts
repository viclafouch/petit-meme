import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { PUBLISHED_MEME_FAKE as MEME } from '~/constants/__tests__/meme.fakes'
import type { MemeWithCategories, MemeWithVideo } from '~/constants/meme'
import { getCrawlerStreamUrl } from '~/lib/crawler-video'

vi.mock(import('~/lib/crawler-video'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    getCrawlerStreamUrl: vi.fn<typeof getCrawlerStreamUrl>()
  }
})

const BUNNY_ID = MEME.video.bunnyId
const CRAWLER_STREAM_URL = `https://cdn-test.petit-meme.io/bcdn_token=HS256-token&token_path=%2F${BUNNY_ID}%2F&expires=4102444800/${BUNNY_ID}/playlist.m3u8`
const EMBED_URL = 'https://www.petit-meme.io/embed/meme-id'
const RAW_THUMBNAIL_URL = `https://cdn-test.petit-meme.io/${BUNNY_ID}/thumbnail.jpg`
const THUMBNAIL_URLS = [
  RAW_THUMBNAIL_URL,
  'https://www.petit-meme.io/api/og?type=thumbnail&id=meme-id&ratio=1x1',
  'https://www.petit-meme.io/api/og?type=thumbnail&id=meme-id&ratio=4x3',
  'https://www.petit-meme.io/api/og?type=thumbnail&id=meme-id&ratio=16x9'
]

const JSON_LD_NODE = z.record(z.string(), z.unknown())

const JSON_LD_GRAPH = z.object({
  '@graph': z.tuple([JSON_LD_NODE, JSON_LD_NODE])
})

type MemeJsonLdParams = {
  meme?: MemeWithVideo & Pick<MemeWithCategories, 'categories'>
  crawlerStreamUrl?: string | null
}

const readMemeJsonLd = async ({
  meme = MEME,
  crawlerStreamUrl = null
}: MemeJsonLdParams = {}) => {
  vi.mocked(getCrawlerStreamUrl).mockResolvedValue(crawlerStreamUrl)

  const { getMemeJsonLd } =
    await import('~/routes/_public__root/memes/-lib/meme-json-ld')
  const [videoNode, breadcrumbNode] = JSON_LD_GRAPH.parse(
    JSON.parse((await getMemeJsonLd(meme)) ?? '')
  )['@graph']

  return { videoNode, breadcrumbNode }
}

describe('video structured data', () => {
  it('should give a Visitor the player only, without a video file URL', async () => {
    const { videoNode } = await readMemeJsonLd()

    expect(videoNode).toMatchObject({ embedUrl: EMBED_URL })
    expect(videoNode).not.toHaveProperty('contentUrl')
  })

  it('should give a verified crawler the signed HLS stream', async () => {
    const { videoNode } = await readMemeJsonLd({
      crawlerStreamUrl: CRAWLER_STREAM_URL
    })

    expect(videoNode).toMatchObject({
      embedUrl: EMBED_URL,
      contentUrl: CRAWLER_STREAM_URL,
      encodingFormat: 'application/vnd.apple.mpegurl'
    })
  })

  it('should offer Google the raw thumbnail first, then a filled one per aspect ratio', async () => {
    const { videoNode } = await readMemeJsonLd()

    expect(videoNode).toMatchObject({ thumbnailUrl: THUMBNAIL_URLS })
  })

  it('should date the video from its publication', async () => {
    const { videoNode } = await readMemeJsonLd()

    expect(videoNode).toMatchObject({
      uploadDate: '2026-01-02T00:00:00.000Z'
    })
  })
})

type MemeCategoryLink = MemeWithCategories['categories'][number]

type LinkCategoryParams = {
  categoryId: string
  slug: string
  title: string
  linkedAt: string
}

const linkCategory = ({
  categoryId,
  slug,
  title,
  linkedAt
}: LinkCategoryParams): MemeCategoryLink => {
  const createdAt = new Date('2025-01-01T00:00:00Z')

  return {
    memeId: MEME.id,
    categoryId,
    createdAt: new Date(linkedAt),
    category: {
      id: categoryId,
      title,
      slug,
      keywords: [],
      family: null,
      emoji: null,
      createdAt,
      updatedAt: createdAt
    }
  }
}

const ANGRY = linkCategory({
  categoryId: 'category-b',
  slug: 'enerve',
  title: 'Énervé',
  linkedAt: '2026-01-01T00:00:00Z'
})
const SOUND = linkCategory({
  categoryId: 'category-a',
  slug: 'son',
  title: 'Son',
  linkedAt: '2026-02-01T00:00:00Z'
})
const SOUND_LINKED_WITH_ANGRY = { ...SOUND, createdAt: ANGRY.createdAt }

const HOME_CRUMB = {
  '@type': 'ListItem',
  position: 1,
  name: 'Accueil',
  item: 'https://www.petit-meme.io/'
}
const MEME_CRUMB = { '@type': 'ListItem', position: 3, name: 'Meme title' }

describe('meme breadcrumb structured data', () => {
  it('should send a Meme without a Category through the whole library', async () => {
    const { breadcrumbNode } = await readMemeJsonLd()

    expect(breadcrumbNode).toStrictEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        HOME_CRUMB,
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Tous les mèmes',
          item: 'https://www.petit-meme.io/memes/category/all'
        },
        MEME_CRUMB
      ]
    })
  })

  it('should lead with the Category linked first, whatever order the links arrive in', async () => {
    const { breadcrumbNode } = await readMemeJsonLd({
      meme: { ...MEME, categories: [SOUND, ANGRY] }
    })

    expect(breadcrumbNode).toStrictEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        HOME_CRUMB,
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Énervé',
          item: 'https://www.petit-meme.io/memes/category/enerve'
        },
        MEME_CRUMB
      ]
    })
  })

  it('should break a tie between Categories linked together by their id', async () => {
    const { breadcrumbNode } = await readMemeJsonLd({
      meme: { ...MEME, categories: [ANGRY, SOUND_LINKED_WITH_ANGRY] }
    })

    expect(breadcrumbNode.itemListElement).toContainEqual({
      '@type': 'ListItem',
      position: 2,
      name: 'Son',
      item: 'https://www.petit-meme.io/memes/category/son'
    })
  })
})
