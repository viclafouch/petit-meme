import { SITE_NAME } from '~/constants/branding'
import { ALL_CATEGORY_SLUG, LEGACY_SORT_CATEGORY_SLUGS } from '~/constants/meme'
import { LLMS_PATHNAME } from '~/constants/seo'
import { sortByMemeCount } from '~/helpers/category'
import { formatClockDuration } from '~/helpers/duration'
import {
  getContentLocaleLabel,
  LOCALE_META,
  localizeCategory,
  localizeMeme
} from '~/helpers/i18n-content'
import { buildMarkdownLink, buildMarkdownPathname } from '~/helpers/markdown'
import { withDefaultMemeTitle } from '~/helpers/meme'
import { buildCategoryPathname, buildMemePathname } from '~/helpers/pathname'
import { buildVideoImageUrl } from '~/lib/bunny-public-urls'
import { buildEmbedUrl, buildUrl } from '~/lib/seo/url'
import { m } from '~/paraglide/messages'
import { getLocale, type Locale, locales } from '~/paraglide/runtime'
import { getFaqItems } from '~/routes/_public__root/_default/faq/-lib/faq-items'
import {
  readCachedCategories,
  readCachedCategoryMemeCounts
} from '~/server/category/category.server'
import { readPublishedMeme } from '~/server/meme/cached-meme.server'
import { readLibraryIndex } from '~/server/meme/library-index.server'
import { readTrendingMemes } from '~/server/meme/trending.server'
import { formatIsoDate } from '~/server/seo/sitemap.server'

type MarkdownPage = {
  title: string
  description: string
  pathname: string
  sections: string[]
}

const buildPageLink = (label: string, pathname: string) => {
  return buildMarkdownLink({
    label,
    url: buildUrl(buildMarkdownPathname(pathname), getLocale())
  })
}

const toMemeLine = (meme: { id: string; title: string }) => {
  const { id, title } = withDefaultMemeTitle(meme)

  return `- ${buildPageLink(title, buildMemePathname(id))}`
}

const findVisibleCategories = async () => {
  const locale = getLocale()
  const [categories, counts] = await Promise.all([
    readCachedCategories(),
    readCachedCategoryMemeCounts(locale)
  ])

  return sortByMemeCount(
    categories.map((category) => {
      return {
        ...localizeCategory(category, locale),
        memeCount: counts.byCategoryId[category.id] ?? 0
      }
    })
  ).filter(({ memeCount }) => {
    return memeCount > 0
  })
}

const buildCategoryList = async () => {
  const categories = await findVisibleCategories()

  return categories
    .map(({ title, slug }) => {
      return `- ${buildPageLink(title, buildCategoryPathname(slug))}`
    })
    .join('\n')
}

const findHomePage = async (): Promise<MarkdownPage> => {
  const [trendingMemes, categoryList] = await Promise.all([
    readTrendingMemes(getLocale()),
    buildCategoryList()
  ])

  return {
    title: m.seo_home_title(),
    description: m.seo_home_description(),
    pathname: '/',
    sections: [
      `## ${m.markdown_trending()}`,
      trendingMemes.map(toMemeLine).join('\n'),
      `## ${m.markdown_categories()}`,
      categoryList
    ]
  }
}

const findFaqPage = (): MarkdownPage => {
  return {
    title: m.seo_faq_title(),
    description: m.seo_faq_description(),
    pathname: '/faq',
    sections: getFaqItems(getLocale()).map(({ question, answer }) => {
      return `## ${question}\n\n${answer}`
    })
  }
}

const findLibraryPage = async (): Promise<MarkdownPage> => {
  const memes = await readLibraryIndex(getLocale())

  return {
    title: m.markdown_library_title(),
    description: m.markdown_library_description(),
    pathname: buildCategoryPathname(ALL_CATEGORY_SLUG),
    sections: [memes.map(toMemeLine).join('\n')]
  }
}

const findCategoryPage = async (slug: string): Promise<MarkdownPage | null> => {
  if (
    slug === ALL_CATEGORY_SLUG ||
    Object.hasOwn(LEGACY_SORT_CATEGORY_SLUGS, slug)
  ) {
    return findLibraryPage()
  }

  const categories = await findVisibleCategories()
  const category = categories.find((item) => {
    return item.slug === slug
  })

  if (!category) {
    return null
  }

  const { title } = category
  const memes = await readLibraryIndex(getLocale())

  return {
    title: m.meme_seo_category_title({ title }),
    description: m.markdown_category_description({ title }),
    pathname: buildCategoryPathname(slug),
    sections: [
      memes
        .filter(({ categorySlugs }) => {
          return categorySlugs.includes(slug)
        })
        .map(toMemeLine)
        .join('\n')
    ]
  }
}

const findMemePage = async (memeId: string): Promise<MarkdownPage | null> => {
  const publishedMeme = await readPublishedMeme(memeId)

  if (!publishedMeme) {
    return null
  }

  const locale = getLocale()
  const meme = withDefaultMemeTitle(localizeMeme(publishedMeme, locale))
  const { title, description, video, contentLocale, keywords } = meme
  const pathname = buildMemePathname(memeId)
  const publicationDate = formatIsoDate(meme.publishedAt ?? meme.createdAt)
  const categoryLinks = meme.categories.map(({ category }) => {
    const localized = localizeCategory(category, locale)

    return buildPageLink(localized.title, buildCategoryPathname(localized.slug))
  })
  const facts = [
    [m.markdown_watch(), buildUrl(pathname, locale)],
    [m.markdown_embed(), buildEmbedUrl(memeId, locale)],
    [m.markdown_thumbnail(), buildVideoImageUrl(video.bunnyId)],
    [m.markdown_duration(), formatClockDuration(video.duration, locale)],
    [m.markdown_language(), getContentLocaleLabel(contentLocale)],
    [m.markdown_categories(), categoryLinks.join(', ')],
    [m.markdown_keywords(), keywords.join(', ')],
    [m.markdown_published(), publicationDate]
  ].filter(([, value]) => {
    return value !== ''
  })

  return {
    title,
    description:
      description === ''
        ? m.seo_meme_fallback_description({ title })
        : description,
    pathname,
    sections: [
      facts
        .map(([label, value]) => {
          return `- ${label}: ${value}`
        })
        .join('\n')
    ]
  }
}

const MEME_PATHNAME = /^\/memes\/(?<memeId>[^/]+)$/u
const CATEGORY_PATHNAME = /^\/memes\/category\/(?<slug>[^/]+)$/u

export const matchHasMarkdownPage = (pathname: string) => {
  return (
    pathname === '/' ||
    pathname === '/faq' ||
    CATEGORY_PATHNAME.test(pathname) ||
    MEME_PATHNAME.test(pathname)
  )
}

const findPage = (pathname: string) => {
  if (pathname === '/') {
    return findHomePage()
  }

  if (pathname === '/faq') {
    return findFaqPage()
  }

  const slug = CATEGORY_PATHNAME.exec(pathname)?.groups?.slug

  if (slug !== undefined) {
    return findCategoryPage(slug)
  }

  const memeId = MEME_PATHNAME.exec(pathname)?.groups?.memeId

  return memeId === undefined ? null : findMemePage(memeId)
}

const buildIndexNotice = () => {
  return `${m.markdown_index()}: ${buildUrl(LLMS_PATHNAME, getLocale())}`
}

export const renderNotFoundPage = () => {
  return `# ${m.markdown_not_found()}\n\n${buildIndexNotice()}\n`
}

export const renderMarkdownPage = async (pathname: string) => {
  const page = await findPage(pathname)

  if (!page) {
    return null
  }

  const { title, description, sections } = page
  const url = buildUrl(page.pathname, getLocale())
  const markdown = [
    [
      '---',
      `title: ${JSON.stringify(title)}`,
      `description: ${JSON.stringify(description)}`,
      `url: ${url}`,
      '---'
    ].join('\n'),
    `> ${buildIndexNotice()}`,
    `# ${title}`,
    description,
    ...sections
  ].join('\n\n')

  return { markdown: `${markdown}\n`, url }
}

const LIBRARY_NOTES = {
  fr: m.llms_note_french,
  en: m.llms_note_english
} as const satisfies Record<Locale, () => string>

const buildOtherLanguages = () => {
  return locales
    .filter((locale) => {
      return locale !== getLocale()
    })
    .map((locale) => {
      const link = buildMarkdownLink({
        label: LOCALE_META[locale].label,
        url: buildUrl(LLMS_PATHNAME, locale)
      })

      return `- ${link}: ${LIBRARY_NOTES[locale]()}`
    })
    .join('\n')
}

export const renderLlmsTxt = async () => {
  const pages = [
    `${buildPageLink(m.markdown_trending(), '/')}: ${m.llms_note_home()}`,
    `${buildPageLink(m.markdown_library_title(), buildCategoryPathname(ALL_CATEGORY_SLUG))}: ${m.llms_note_library()}`,
    `${buildPageLink(m.seo_faq_title(), '/faq')}: ${m.llms_note_faq()}`
  ].map((line) => {
    return `- ${line}`
  })

  return `${[
    `# ${SITE_NAME}`,
    `> ${m.faq_a_what()}`,
    m.llms_guide(),
    `## ${m.markdown_pages()}`,
    pages.join('\n'),
    `## ${m.llms_other_language()}`,
    buildOtherLanguages(),
    `## ${m.markdown_categories()}`,
    await buildCategoryList()
  ].join('\n\n')}\n`
}
