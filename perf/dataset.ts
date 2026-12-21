import { MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'

type CategoryFamily = 'MOOD' | 'REPLY' | 'THEME' | 'SOURCE'

const CATEGORIES = [
  {
    slug: 'tv',
    title: 'Vu à la télé',
    englishTitle: 'Seen on TV',
    family: 'SOURCE',
    emoji: 'television',
    productionMemeCount: 108
  },
  {
    slug: 'theater',
    title: 'Cinéma',
    englishTitle: 'Cinema',
    family: 'SOURCE',
    emoji: 'clapper-board',
    productionMemeCount: 81
  },
  {
    slug: 'angry',
    title: 'Énervé',
    englishTitle: 'Angry',
    family: 'MOOD',
    emoji: 'pouting-face',
    productionMemeCount: 42
  },
  {
    slug: 'youtube',
    title: 'YouTube',
    englishTitle: 'YouTube',
    family: 'SOURCE',
    emoji: 'play-button',
    productionMemeCount: 41
  },
  {
    slug: 'food',
    title: 'Nourriture',
    englishTitle: 'Food',
    family: 'THEME',
    emoji: 'hamburger',
    productionMemeCount: 37
  },
  {
    slug: 'insult',
    title: 'Insulte',
    englishTitle: 'Insult',
    family: 'REPLY',
    emoji: 'face-with-symbols-on-mouth',
    productionMemeCount: 36
  },
  {
    slug: 'work',
    title: 'Travail',
    englishTitle: 'Work',
    family: 'THEME',
    emoji: 'briefcase',
    productionMemeCount: 36
  },
  {
    slug: 'politics-in-france',
    title: 'Politique en France',
    englishTitle: 'Politics in France',
    family: 'THEME',
    emoji: 'classical-building',
    productionMemeCount: 30
  },
  {
    slug: 'happy',
    title: 'Heureux',
    englishTitle: 'Happy',
    family: 'MOOD',
    emoji: 'beaming-face-with-smiling-eyes',
    productionMemeCount: 24
  },
  {
    slug: 'fight',
    title: 'Bagarre',
    englishTitle: 'Fight',
    family: 'THEME',
    emoji: 'boxing-glove',
    productionMemeCount: 24
  },
  {
    slug: 'twitch',
    title: 'Twitch',
    englishTitle: 'Twitch',
    family: 'SOURCE',
    emoji: 'studio-microphone',
    productionMemeCount: 22
  },
  {
    slug: 'question',
    title: 'Question',
    englishTitle: 'Question',
    family: 'REPLY',
    emoji: 'thinking-face',
    productionMemeCount: 20
  },
  {
    slug: 'video-games',
    title: 'Jeux vidéo',
    englishTitle: 'Video Games',
    family: 'SOURCE',
    emoji: 'joystick',
    productionMemeCount: 20
  },
  {
    slug: 'celebrate',
    title: 'Célébrer',
    englishTitle: 'Celebrate',
    family: 'MOOD',
    emoji: 'partying-face',
    productionMemeCount: 19
  },
  {
    slug: 'beauf',
    title: 'Beauf',
    englishTitle: 'Trashy',
    family: 'THEME',
    emoji: 'billed-cap',
    productionMemeCount: 19
  },
  {
    slug: 'sad',
    title: 'Triste',
    englishTitle: 'Sad',
    family: 'MOOD',
    emoji: 'crying-face',
    productionMemeCount: 18
  },
  {
    slug: 'flirt',
    title: 'Drague',
    englishTitle: 'Flirt',
    family: 'REPLY',
    emoji: 'smirking-face',
    productionMemeCount: 17
  },
  {
    slug: 'sport',
    title: 'Sport',
    englishTitle: 'Sport',
    family: 'THEME',
    emoji: 'soccer-ball',
    productionMemeCount: 17
  },
  {
    slug: 'music',
    title: 'Son',
    englishTitle: 'Sound',
    family: 'SOURCE',
    emoji: 'musical-note',
    productionMemeCount: 15
  },
  {
    slug: 'cringe',
    title: 'Gênant',
    englishTitle: 'Cringe',
    family: 'MOOD',
    emoji: 'grimacing-face',
    productionMemeCount: 15
  },
  {
    slug: 'laught',
    title: 'Rire',
    englishTitle: 'Laugh',
    family: 'MOOD',
    emoji: 'face-with-tears-of-joy',
    productionMemeCount: 10
  },
  {
    slug: 'alcool',
    title: 'Alcool',
    englishTitle: 'Alcool',
    family: 'THEME',
    emoji: 'clinking-beer-mugs',
    productionMemeCount: 8
  },
  {
    slug: 'no',
    title: 'Non',
    englishTitle: 'No',
    family: 'REPLY',
    emoji: 'cross-mark',
    productionMemeCount: 6
  },
  {
    slug: 'thanks',
    title: 'Merci',
    englishTitle: 'Thanks',
    family: 'REPLY',
    emoji: 'folded-hands',
    productionMemeCount: 3
  }
] as const satisfies readonly {
  slug: string
  title: string
  englishTitle: string
  family: CategoryFamily
  emoji: string
  productionMemeCount: number
}[]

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
const SEED = 20_261_220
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

const MULBERRY32 = {
  increment: 1_831_565_813,
  firstShift: 15,
  secondShift: 7,
  secondMultiplier: 61,
  lastShift: 14,
  range: 4_294_967_296
} as const

const createMulberry32Random = (seed: number) => {
  let state = seed

  return () => {
    state = Math.imul(state + MULBERRY32.increment, 1)
    let mixed = Math.imul(state ^ (state >>> MULBERRY32.firstShift), 1 | state)
    mixed =
      (mixed +
        Math.imul(
          mixed ^ (mixed >>> MULBERRY32.secondShift),
          MULBERRY32.secondMultiplier | mixed
        )) ^
      mixed

    return ((mixed ^ (mixed >>> MULBERRY32.lastShift)) >>> 0) / MULBERRY32.range
  }
}

const random = createMulberry32Random(SEED)

const pickInteger = (min: number, max: number) => {
  return min + Math.floor(random() * (max - min + 1))
}

const pickWeighted = (weights: readonly number[]) => {
  const total = weights.reduce((sum, weight) => {
    return sum + weight
  }, 0)
  let threshold = random() * total

  for (const [index, weight] of weights.entries()) {
    threshold -= weight

    if (threshold < 0) {
      return index
    }
  }

  return weights.length - 1
}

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
