import type { MemePageData } from '~/server/meme/meme-page.server'

const PUBLISHED_AT = new Date('2026-11-01T10:00:00.000Z')
const DATES = { createdAt: PUBLISHED_AT, updatedAt: PUBLISHED_AT }

export const buildFakeMeme = (
  overrides: Partial<MemePageData> = {}
): MemePageData => {
  const { id = 'meme-id' } = overrides

  return {
    id,
    title: 'Titre du mème',
    videoId: 7,
    viewCount: 3,
    shareCount: 0,
    downloadCount: 0,
    tweetUrl: null,
    description: '',
    keywords: ['bulles'],
    contentLocale: 'UNIVERSAL',
    ...DATES,
    publishedAt: PUBLISHED_AT,
    status: 'PUBLISHED',
    video: {
      id: 7,
      bunnyId: 'video-guid',
      duration: 9,
      width: null,
      height: 1920,
      bunnyStatus: 4
    },
    categories: [
      {
        memeId: id,
        categoryId: 'chats',
        createdAt: PUBLISHED_AT,
        category: {
          id: 'chats',
          title: 'Chats',
          slug: 'chats',
          keywords: [],
          family: 'THEME',
          emoji: null,
          ...DATES,
          translations: [
            {
              id: 'chats-en',
              categoryId: 'chats',
              locale: 'en',
              title: 'Cats',
              keywords: [],
              ...DATES
            }
          ]
        }
      }
    ],
    translations: [
      {
        id: `${id}-en`,
        memeId: id,
        locale: 'en',
        title: 'Meme title',
        description: '',
        keywords: [],
        ...DATES
      }
    ],
    _count: { bookmarkedBy: 2 },
    categoryIdsInFilingOrder: ['chats'],
    ...overrides
  }
}
