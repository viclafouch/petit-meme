import { MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'
import { CATEGORIES } from './categories'
import { pickInteger, pickWeighted, random } from './seeded-random'

const MEME_COUNT = 560
const PENDING_COUNT = 8
const ARCHIVED_COUNT = 4
const PRODUCTION_PUBLISHED_MEMES = 548
const PRODUCTION_ENGLISH_MEMES = 29
const PRODUCTION_UNIVERSAL_MEMES = 160
const SHARE_OF_ENGLISH = PRODUCTION_ENGLISH_MEMES / PRODUCTION_PUBLISHED_MEMES
const SHARE_OF_UNIVERSAL =
  PRODUCTION_UNIVERSAL_MEMES / PRODUCTION_PUBLISHED_MEMES
const PRODUCTION_MEMES_BY_CATEGORY_COUNT = {
  none: 207,
  one: 140,
  two: 135,
  three: 57,
  four: 18,
  five: 3
} as const
const CATEGORY_COUNT_WEIGHTS = Object.values(PRODUCTION_MEMES_BY_CATEGORY_COUNT)
const LIBRARY_AGE_DAYS = 980
const VIEW_DAYS = 14
const KEYWORD_DRAWS = 8
const TITLE_WORDS = { min: 4, max: 8 } as const
const DESCRIPTION_WORDS = { min: 24, max: 34 } as const
const DURATION_SECONDS = { min: 2, max: 40 } as const
const MAX_SHARES = 40
const MAX_DOWNLOADS = 80
const SHARE_OF_PORTRAIT = 0.6
const SHORT_SIDE = 720
const LONG_SIDE = 1280
const VIEW_COUNT = { floor: 100, spread: 1400, skew: 4 } as const
const RECENT_VIEWERS = { daily: 10, skew: 3 } as const
const ID_RADIX = 36
const ID_DIGITS = 6
const HEX_RADIX = 16
const BUNNY_ID_TAIL_DIGITS = 12
const USER_COUNT = 40
export const SIGNED_IN_USER_COUNT = 2
const SIGNED_IN_USER_BOOKMARKS = 12
const MAX_BOOKMARKS = 8
const DAY_MS = 86_400_000

const FRENCH_WORDS = [
  'quand',
  'le',
  'patron',
  'arrive',
  'au',
  'bureau',
  'sans',
  'prévenir',
  'cette',
  'réaction',
  'incroyable',
  'du',
  'public',
  'en',
  'direct',
  'à',
  'la',
  'télé',
  'il',
  'pète',
  'un',
  'câble',
  'devant',
  'tout',
  'monde',
  'non',
  'mais',
  'allô',
  'quoi',
  'mon',
  'reuf',
  'dimanche',
  'soir',
  'chez',
  'mamie',
  'apéro',
  'gênant',
  'cinéma'
] as const

const ENGLISH_WORDS = [
  'when',
  'the',
  'boss',
  'walks',
  'into',
  'office',
  'without',
  'warning',
  'this',
  'reaction',
  'live',
  'on',
  'television',
  'he',
  'loses',
  'it',
  'in',
  'front',
  'of',
  'everyone',
  'no',
  'way',
  'bro',
  'sunday',
  'night',
  'at',
  'grandma',
  'awkward',
  'movie',
  'scene'
] as const

const writeSentence = (words: readonly string[], wordCount: number) => {
  const sentence = Array.from({ length: wordCount }, () => {
    return words[pickInteger(0, words.length - 1)]
  }).join(' ')

  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

const pickKeywords = (words: readonly string[]) => {
  return [
    ...new Set(
      Array.from({ length: KEYWORD_DRAWS }, () => {
        return words[pickInteger(0, words.length - 1)] ?? ''
      })
    )
  ]
}

const pickContentLocale = () => {
  const draw = random()

  if (draw < SHARE_OF_ENGLISH) {
    return MemeContentLocale.EN
  }

  if (draw < SHARE_OF_ENGLISH + SHARE_OF_UNIVERSAL) {
    return MemeContentLocale.UNIVERSAL
  }

  return MemeContentLocale.FR
}

const pickStatus = (index: number) => {
  if (index < PENDING_COUNT) {
    return MemeStatus.PENDING
  }

  if (index < PENDING_COUNT + ARCHIVED_COUNT) {
    return MemeStatus.ARCHIVED
  }

  return MemeStatus.PUBLISHED
}

const pickCategorySlugs = () => {
  const count = pickWeighted(CATEGORY_COUNT_WEIGHTS)
  const weights = CATEGORIES.map((category) => {
    return category.productionMemeCount
  })
  const slugs = new Set<string>()

  while (slugs.size < count) {
    slugs.add(CATEGORIES[pickWeighted(weights)]?.slug ?? 'tv')
  }

  return [...slugs]
}

const pickLongTailViewCount = () => {
  return Math.round(
    VIEW_COUNT.floor + VIEW_COUNT.spread * random() ** VIEW_COUNT.skew
  )
}

const toMemeId = (index: number) => {
  return `perfmeme${index.toString(ID_RADIX).padStart(ID_DIGITS, '0')}`
}

const toBunnyId = (index: number) => {
  return `0000beef-0000-4000-8000-${index.toString(HEX_RADIX).padStart(BUNNY_ID_TAIL_DIGITS, '0')}`
}

export const PERF_CATEGORIES = CATEGORIES.map(
  ({ slug, title, englishTitle, family, emoji }) => {
    return {
      id: `perf-category-${slug}`,
      slug,
      title,
      family,
      emoji,
      keywords: pickKeywords(FRENCH_WORDS),
      translations: [
        { locale: 'fr', title, keywords: pickKeywords(FRENCH_WORDS) },
        {
          locale: 'en',
          title: englishTitle,
          keywords: pickKeywords(ENGLISH_WORDS)
        }
      ]
    }
  }
)

const buildTranslations = (contentLocale: MemeContentLocale) => {
  const french = {
    locale: 'fr',
    title: writeSentence(
      FRENCH_WORDS,
      pickInteger(TITLE_WORDS.min, TITLE_WORDS.max)
    ),
    description: writeSentence(
      FRENCH_WORDS,
      pickInteger(DESCRIPTION_WORDS.min, DESCRIPTION_WORDS.max)
    ),
    keywords: pickKeywords(FRENCH_WORDS)
  }
  const english = {
    locale: 'en',
    title: writeSentence(
      ENGLISH_WORDS,
      pickInteger(TITLE_WORDS.min, TITLE_WORDS.max)
    ),
    description: writeSentence(
      ENGLISH_WORDS,
      pickInteger(DESCRIPTION_WORDS.min, DESCRIPTION_WORDS.max)
    ),
    keywords: pickKeywords(ENGLISH_WORDS)
  }

  if (contentLocale === MemeContentLocale.UNIVERSAL) {
    return [french, english]
  }

  return contentLocale === MemeContentLocale.EN ? [english] : [french]
}

export const PERF_MEMES = Array.from({ length: MEME_COUNT }, (_, index) => {
  const contentLocale = pickContentLocale()
  const translations = buildTranslations(contentLocale)
  const record = translations[0] ?? {
    title: '',
    description: '',
    keywords: []
  }
  const status = pickStatus(index)
  const ageDays = pickInteger(1, LIBRARY_AGE_DAYS)

  return {
    id: toMemeId(index),
    title: record.title,
    description: record.description,
    keywords: record.keywords,
    contentLocale,
    status,
    viewCount: pickLongTailViewCount(),
    shareCount: pickInteger(0, MAX_SHARES),
    downloadCount: pickInteger(0, MAX_DOWNLOADS),
    ageDays,
    isPublished: status !== MemeStatus.PENDING,
    bunnyId: toBunnyId(index),
    duration: pickInteger(DURATION_SECONDS.min, DURATION_SECONDS.max),
    width: random() < SHARE_OF_PORTRAIT ? SHORT_SIDE : LONG_SIDE,
    height: random() < SHARE_OF_PORTRAIT ? LONG_SIDE : SHORT_SIDE,
    categorySlugs: pickCategorySlugs(),
    translations,
    recentViewersOverTrendingWindow: Math.round(
      RECENT_VIEWERS.daily * random() ** RECENT_VIEWERS.skew * VIEW_DAYS
    )
  }
})

export const PERF_USERS = Array.from({ length: USER_COUNT }, (_, index) => {
  return {
    id: `perf-user-${index}`,
    name: `Perf User ${index}`,
    email: `perf-user-${index}@petit-meme.test`,
    bookmarkCount:
      index < SIGNED_IN_USER_COUNT
        ? SIGNED_IN_USER_BOOKMARKS
        : pickInteger(0, MAX_BOOKMARKS)
  }
})

export const readTodayUtcMidnight = () => {
  return Math.floor(Date.now() / DAY_MS) * DAY_MS
}

export const PERF_PASSWORD = 'perf-password-1234'

export const PERF_VIEW_DAYS = VIEW_DAYS

export const pickBookmarkedMemeIds = (count: number) => {
  const published = PERF_MEMES.filter((meme) => {
    return meme.status === MemeStatus.PUBLISHED
  })

  return [
    ...new Set(
      Array.from({ length: count }, () => {
        return published[pickInteger(0, published.length - 1)]?.id ?? ''
      })
    )
  ]
}
