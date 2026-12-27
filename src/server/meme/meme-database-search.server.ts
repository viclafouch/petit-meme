import { or } from '@prisma/orm-postgres/orm-client'
import { MEMES_PER_PAGE, type MemesSort } from '~/constants/meme'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { toContainsPattern } from '~/db/like-pattern.server'
import type { Filter, FilterFields } from '~/db/types'
import { localizeMemes, VISIBLE_CONTENT_LOCALES } from '~/helpers/i18n-content'
import type { Locale } from '~/paraglide/runtime'
import { withLocalizedTexts } from '~/server/meme/meme-rows.server'
import { buildVisibleMemeFilter } from '~/server/meme/published-meme.server'
import { readTrendingMemes } from '~/server/meme/trending.server'

const SEARCH_TERM_SEPARATOR = /\s+/u

const matchHasKeyword = (
  keywords: FilterFields<'Meme' | 'MemeTranslation'>['keywords'],
  keyword: string
) => {
  return db.raw.sql`${keyword} = ANY(${keywords})`.returns('pg/bool@1')
}

const buildTermFilter = (term: string): Filter<'Meme'> => {
  const pattern = toContainsPattern(term)
  const keyword = term.toLowerCase()

  return (meme) => {
    return or(
      meme.title.ilike(pattern),
      meme.description.ilike(pattern),
      matchHasKeyword(meme.keywords, keyword),
      meme.translations.some((translation) => {
        return or(
          translation.title.ilike(pattern),
          translation.description.ilike(pattern),
          matchHasKeyword(translation.keywords, keyword)
        )
      }),
      meme.categories.some((memeCategory) => {
        return memeCategory.category.some((category) => {
          return or(
            category.title.ilike(pattern),
            category.translations.some((translation) => {
              return translation.title.ilike(pattern)
            })
          )
        })
      })
    )
  }
}

const buildQueryFilters = (query: string | undefined) => {
  const terms = (query ?? '').split(SEARCH_TERM_SEPARATOR).filter(Boolean)

  return terms.map(buildTermFilter)
}

const orderByPopularity = db.orm.public.Meme.fragment((memes) => {
  return memes.orderBy([
    (meme) => {
      return meme.viewCount.desc()
    },
    (meme) => {
      return meme.shareCount.desc()
    },
    (meme) => {
      return meme.downloadCount.desc()
    },
    (meme) => {
      return meme.publishedAt.desc()
    },
    (meme) => {
      return meme.id.asc()
    }
  ])
})

const orderByPublication = db.orm.public.Meme.fragment((memes) => {
  return memes.orderBy([
    (meme) => {
      return meme.publishedAt.desc()
    },
    (meme) => {
      return meme.id.asc()
    }
  ])
})

const ORDER_BY_SORT = {
  new: orderByPublication,
  popular: orderByPopularity,
  relevance: orderByPopularity,
  trending: orderByPopularity
} as const satisfies Record<MemesSort, typeof orderByPopularity>

type FindMemesPageParams = {
  locale: Locale
  filters: Filter<'Meme'>[]
  sort: MemesSort
  skip: number
}

const findMemesPage = async ({
  locale,
  filters,
  sort,
  skip
}: FindMemesPageParams) => {
  const matchingMemes = filters.reduce(
    (memes, filter) => {
      return memes.where(filter)
    },
    db.orm.public.Meme.where(
      buildVisibleMemeFilter(VISIBLE_CONTENT_LOCALES[locale])
    )
  )
  const [memes, total] = await Promise.all([
    matchingMemes
      .with(ORDER_BY_SORT[sort])
      .with(withLocalizedTexts)
      .offset(skip)
      .limit(MEMES_PER_PAGE)
      .all(),
    countRows(matchingMemes)
  ])

  return { memes: localizeMemes(memes, locale), total }
}

export type ListLibraryMemesParams = {
  locale: Locale
  page: number
  sort: MemesSort
  query: string | undefined
  category: string | undefined
}

const findTrendingLibraryMemes = async (locale: Locale, page: number) => {
  const firstPageMemes = await readTrendingMemes(locale)
  const firstPageIds = firstPageMemes.map(({ id }) => {
    return id
  })

  if (page <= 1) {
    const total = await countRows(
      db.orm.public.Meme.where(
        buildVisibleMemeFilter(VISIBLE_CONTENT_LOCALES[locale])
      )
    )

    return {
      memes: firstPageMemes,
      queryID: undefined,
      page: 1,
      total,
      hasNextPage: total > firstPageIds.length
    }
  }

  const skip = (page - 2) * MEMES_PER_PAGE
  const remaining = await findMemesPage({
    locale,
    filters: [
      (meme) => {
        return meme.id.notIn(firstPageIds)
      }
    ],
    sort: 'trending',
    skip
  })

  return {
    memes: remaining.memes,
    queryID: undefined,
    page,
    total: firstPageIds.length + remaining.total,
    hasNextPage: skip + MEMES_PER_PAGE < remaining.total
  }
}

const buildCategoryFilter = (slug: string): Filter<'Meme'> => {
  return (meme) => {
    return meme.categories.some((memeCategory) => {
      return memeCategory.category.some({ slug })
    })
  }
}

export const findLibraryMemes = async ({
  locale,
  page,
  sort,
  query,
  category
}: ListLibraryMemesParams) => {
  if (sort === 'trending' && !query && !category) {
    return findTrendingLibraryMemes(locale, page)
  }

  const skip = (page - 1) * MEMES_PER_PAGE
  const { memes, total } = await findMemesPage({
    locale,
    filters: [
      ...(category ? [buildCategoryFilter(category)] : []),
      ...buildQueryFilters(query)
    ],
    sort,
    skip
  })

  return {
    memes,
    queryID: undefined,
    page,
    total,
    hasNextPage: skip + MEMES_PER_PAGE < total
  }
}
