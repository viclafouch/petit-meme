import type { MemeWithCategories, MemeWithVideo } from '~/constants/meme'

export const PUBLISHED_MEME_FAKE = {
  id: 'meme-id',
  title: 'Meme title',
  videoId: 1,
  viewCount: 10,
  shareCount: 0,
  downloadCount: 0,
  tweetUrl: null,
  description: 'Meme description',
  keywords: ['keyword'],
  contentLocale: 'FR',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  publishedAt: new Date('2026-01-02T00:00:00Z'),
  status: 'PUBLISHED',
  video: {
    id: 1,
    bunnyId: 'video-guid',
    duration: 12,
    width: null,
    height: null,
    bunnyStatus: 3
  },
  categories: []
} as const satisfies MemeWithVideo & MemeWithCategories
