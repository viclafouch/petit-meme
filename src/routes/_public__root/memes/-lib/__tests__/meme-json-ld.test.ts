import { describe, expect, it } from 'vitest'
import { PUBLISHED_MEME_FAKE as MEME } from '~/constants/__tests__/meme.fakes'
import type { MemeWithCategories } from '~/constants/meme'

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

const importMemeJsonLd = () => {
  return import('~/routes/_public__root/memes/-lib/meme-json-ld')
}

describe('video structured data', () => {
  it('should give a Visitor the player only, without a video file URL', async () => {
    const { buildVideoNode } = await importMemeJsonLd()

    const videoObject = buildVideoNode(MEME, null)

    expect(videoObject).toMatchObject({ embedUrl: EMBED_URL })
    expect(videoObject).not.toHaveProperty('contentUrl')
  })

  it('should give a verified crawler the signed HLS stream', async () => {
    const { buildVideoNode } = await importMemeJsonLd()

    expect(buildVideoNode(MEME, CRAWLER_STREAM_URL)).toMatchObject({
      embedUrl: EMBED_URL,
      contentUrl: CRAWLER_STREAM_URL,
      encodingFormat: 'application/vnd.apple.mpegurl'
    })
  })

  it('should offer Google the raw thumbnail first, then a filled one per aspect ratio', async () => {
    const { buildVideoNode } = await importMemeJsonLd()

    expect(buildVideoNode(MEME, null)).toMatchObject({
      thumbnailUrl: THUMBNAIL_URLS
    })
  })

  it('should date the video from its publication', async () => {
    const { buildVideoNode } = await importMemeJsonLd()

    expect(buildVideoNode(MEME, null)).toMatchObject({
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
    const { buildMemeBreadcrumbNode } = await importMemeJsonLd()

    expect(buildMemeBreadcrumbNode(MEME)).toStrictEqual({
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
    const { buildMemeBreadcrumbNode } = await importMemeJsonLd()

    expect(
      buildMemeBreadcrumbNode({ ...MEME, categories: [SOUND, ANGRY] })
    ).toStrictEqual({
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
    const { buildMemeBreadcrumbNode } = await importMemeJsonLd()

    expect(
      buildMemeBreadcrumbNode({
        ...MEME,
        categories: [ANGRY, SOUND_LINKED_WITH_ANGRY]
      }).itemListElement
    ).toContainEqual({
      '@type': 'ListItem',
      position: 2,
      name: 'Son',
      item: 'https://www.petit-meme.io/memes/category/son'
    })
  })
})
