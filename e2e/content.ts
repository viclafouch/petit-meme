import { MEMES_PER_PAGE } from '~/constants/meme'
import { DAY, THIRTY_DAYS_MS } from '~/constants/time'
import type {
  Category,
  CategoryTranslation,
  Meme,
  MemeTranslation,
  Video
} from '~/db/generated/prisma/client'
import { MemeContentLocale } from '~/db/generated/prisma/enums'
import {
  findTranslationByLocale,
  VISIBLE_CONTENT_LOCALES
} from '~/helpers/i18n-content'
import type { Locale } from '~/paraglide/runtime'
import { FIXTURE_VIDEO } from './emulators/bunny/fixture/video'
import { E2E_VIDEO_BUNNY_ID } from './env'
import { E2E_ENGLISH_LOCALE } from './locales'

export const E2E_VIDEO_DURATION = FIXTURE_VIDEO.duration
export const E2E_VIDEO_DIMENSIONS = {
  width: FIXTURE_VIDEO.width,
  height: FIXTURE_VIDEO.height
} as const

export type E2eCategory = {
  id: Category['id']
  slug: Category['slug']
  title: Category['title']
  keywords: readonly string[]
  translations: readonly {
    locale: Locale
    title: CategoryTranslation['title']
    keywords: readonly string[]
  }[]
}

export type E2eMeme = {
  id: Meme['id']
  title: Meme['title']
  description: Meme['description']
  keywords: readonly string[]
  contentLocale: Meme['contentLocale']
  viewCount: Meme['viewCount']
  bunnyId: Video['bunnyId']
  dimensions?: { width: number; height: number }
  publishedDaysAgo: number
  categorySlugs: readonly Category['slug'][]
  translations: readonly {
    locale: Locale
    title: MemeTranslation['title']
    description: MemeTranslation['description']
    keywords: readonly string[]
  }[]
}

export const E2E_CATEGORIES = {
  chats: {
    id: 'e2e-category-chats',
    slug: 'chats',
    title: 'Chats',
    keywords: ['chat', 'félin'],
    translations: [
      { locale: 'fr', title: 'Chats', keywords: ['chat', 'félin'] },
      { locale: 'en', title: 'Cats', keywords: ['cat', 'feline'] }
    ]
  },
  politique: {
    id: 'e2e-category-politique',
    slug: 'politique',
    title: 'Politique',
    keywords: ['politique', 'débat'],
    translations: [
      { locale: 'fr', title: 'Politique', keywords: ['politique', 'débat'] },
      { locale: 'en', title: 'Politics', keywords: ['politics', 'debate'] }
    ]
  }
} as const satisfies Record<string, E2eCategory>

export const E2E_UNIQUE_SEARCH_WORD = 'ornithorynque'

export const E2E_MISSING_MEME_ID = 'e2e-meme-missing'

export const E2E_NAMED_MEMES = {
  mostViewed: {
    id: 'e2e-meme-most-viewed',
    title: 'Le chat qui veut un cookie',
    description: 'Il le veut vraiment.',
    keywords: ['chat', 'cookie'],
    contentLocale: MemeContentLocale.FR,
    viewCount: 9000,
    bunnyId: E2E_VIDEO_BUNNY_ID,
    publishedDaysAgo: 200,
    categorySlugs: ['chats'],
    translations: [
      {
        locale: 'fr',
        title: 'Le chat qui veut un cookie',
        description: 'Il le veut vraiment.',
        keywords: ['chat', 'cookie']
      }
    ]
  },
  searchTarget: {
    id: 'e2e-meme-search-target',
    title: `L'${E2E_UNIQUE_SEARCH_WORD} perplexe`,
    description: 'Il ne comprend pas non plus.',
    keywords: [E2E_UNIQUE_SEARCH_WORD],
    contentLocale: MemeContentLocale.FR,
    viewCount: 8000,
    bunnyId: 'e2e-video-search-target',
    publishedDaysAgo: 180,
    categorySlugs: [],
    translations: [
      {
        locale: 'fr',
        title: `L'${E2E_UNIQUE_SEARCH_WORD} perplexe`,
        description: 'Il ne comprend pas non plus.',
        keywords: [E2E_UNIQUE_SEARCH_WORD]
      }
    ]
  },
  english: {
    id: 'e2e-meme-english',
    title: 'The cat that steals bread',
    description: 'It steals the whole loaf.',
    keywords: ['cat', 'bread'],
    contentLocale: MemeContentLocale.EN,
    viewCount: 7000,
    bunnyId: 'e2e-video-english',
    publishedDaysAgo: 4,
    categorySlugs: ['chats'],
    translations: [
      {
        locale: 'en',
        title: 'The cat that steals bread',
        description: 'It steals the whole loaf.',
        keywords: ['cat', 'bread']
      }
    ]
  },
  universal: {
    id: 'e2e-meme-universal',
    title: 'Le lampadaire qui tombe',
    description: 'Aucune langue nécessaire.',
    keywords: ['lampadaire'],
    contentLocale: MemeContentLocale.UNIVERSAL,
    viewCount: 6000,
    bunnyId: 'e2e-video-universal',
    publishedDaysAgo: 2,
    categorySlugs: ['politique'],
    translations: [
      {
        locale: 'fr',
        title: 'Le lampadaire qui tombe',
        description: 'Aucune langue nécessaire.',
        keywords: ['lampadaire']
      },
      {
        locale: 'en',
        title: 'The falling street lamp',
        description: 'No language needed.',
        keywords: ['lamp']
      }
    ]
  },
  recentlyPublished: {
    id: 'e2e-meme-recently-published',
    title: 'Le débat interrompu par un pigeon',
    description: 'Le pigeon avait raison.',
    keywords: ['pigeon', 'débat'],
    contentLocale: MemeContentLocale.FR,
    viewCount: 5000,
    bunnyId: 'e2e-video-recently-published',
    publishedDaysAgo: 3,
    categorySlugs: ['politique'],
    translations: [
      {
        locale: 'fr',
        title: 'Le débat interrompu par un pigeon',
        description: 'Le pigeon avait raison.',
        keywords: ['pigeon', 'débat']
      }
    ]
  }
} as const satisfies Record<string, E2eMeme>

const FILLER_MEME_COUNT = 48
const FRENCH_FILLER_EVERY = 3
const FILLER_TOP_VIEW_COUNT = 3000
const FILLER_VIEW_COUNT_STEP = 10
const FILLER_MIN_DAYS_AGO = 60

const buildFillerMeme = (rank: number): E2eMeme => {
  const paddedRank = String(rank).padStart(2, '0')
  const isUniversal = rank % FRENCH_FILLER_EVERY !== 0
  const frenchTitle = `Meme de démonstration ${paddedRank}`
  const frenchDescription = `Meme semé pour la liste, rang ${rank}.`

  const frenchTranslation = {
    locale: 'fr',
    title: frenchTitle,
    description: frenchDescription,
    keywords: ['démonstration']
  } as const satisfies E2eMeme['translations'][number]

  const englishTranslation = {
    locale: 'en',
    title: `Demonstration meme ${paddedRank}`,
    description: `Meme seeded for the library, rank ${rank}.`,
    keywords: ['demonstration']
  } as const satisfies E2eMeme['translations'][number]

  return {
    id: `e2e-meme-filler-${paddedRank}`,
    title: frenchTitle,
    description: frenchDescription,
    keywords: ['démonstration'],
    contentLocale: isUniversal
      ? MemeContentLocale.UNIVERSAL
      : MemeContentLocale.FR,
    viewCount: FILLER_TOP_VIEW_COUNT - rank * FILLER_VIEW_COUNT_STEP,
    bunnyId: `e2e-video-filler-${paddedRank}`,
    publishedDaysAgo: FILLER_MIN_DAYS_AGO + rank,
    categorySlugs: [],
    translations: isUniversal
      ? [frenchTranslation, englishTranslation]
      : [frenchTranslation]
  }
}

export const E2E_FILLER_MEMES = Array.from(
  { length: FILLER_MEME_COUNT },
  (_, index) => {
    return buildFillerMeme(index + 1)
  }
)

export const E2E_LANDSCAPE_MEME = {
  ...buildFillerMeme(FILLER_MEME_COUNT),
  dimensions: { width: 1280, height: 720 }
} satisfies E2eMeme

export const E2E_MEMES: readonly E2eMeme[] = [
  ...Object.values(E2E_NAMED_MEMES),
  ...E2E_FILLER_MEMES.slice(0, -1),
  E2E_LANDSCAPE_MEME
]

const NEWS_WINDOW_IN_DAYS = THIRTY_DAYS_MS / DAY

export const E2E_RECENT_MEMES = E2E_MEMES.filter((meme) => {
  return meme.publishedDaysAgo < NEWS_WINDOW_IN_DAYS
})

const sortByViewCount = (memes: readonly E2eMeme[]) => {
  return memes.toSorted((first, second) => {
    return second.viewCount - first.viewCount
  })
}

export const localizeE2eMeme = (meme: E2eMeme, locale: Locale): E2eMeme => {
  const translation = findTranslationByLocale([...meme.translations], locale)

  if (!translation) {
    throw new Error(`Meme ${meme.id} carries no ${locale} translation.`)
  }

  return {
    ...meme,
    title: translation.title,
    description: translation.description,
    keywords: translation.keywords
  }
}

export const getE2eCategoryTitle = (category: E2eCategory, locale: Locale) => {
  const translation = findTranslationByLocale(
    [...category.translations],
    locale
  )

  if (!translation) {
    throw new Error(`Category ${category.slug} carries no ${locale} title.`)
  }

  return translation.title
}

const ENGLISH_MEMES_BY_VIEW_COUNT = sortByViewCount(
  E2E_MEMES.filter((meme) => {
    return VISIBLE_CONTENT_LOCALES[E2E_ENGLISH_LOCALE].includes(
      meme.contentLocale
    )
  })
).map((meme) => {
  return localizeE2eMeme(meme, E2E_ENGLISH_LOCALE)
})

export const E2E_ENGLISH_FIRST_PAGE_MEMES = ENGLISH_MEMES_BY_VIEW_COUNT.slice(
  0,
  MEMES_PER_PAGE
)
export const E2E_ENGLISH_SECOND_PAGE_MEMES =
  ENGLISH_MEMES_BY_VIEW_COUNT.slice(MEMES_PER_PAGE)
