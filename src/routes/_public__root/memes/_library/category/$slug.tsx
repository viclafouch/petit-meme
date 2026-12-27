import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { HTTP_STATUS } from '~/constants/http'
import {
  ALL_CATEGORY_SLUG,
  LEGACY_SORT_CATEGORY_SLUGS,
  MEMES_SEARCH_SCHEMA
} from '~/constants/meme'
import { buildCategoryPathname } from '~/helpers/pathname'
import { buildCategoryCrumb } from '~/lib/seo/json-ld'
import { buildSeo } from '~/lib/seo/meta'
import {
  getBreadcrumbJsonLd,
  renderJsonLdScripts
} from '~/lib/seo/page-json-ld'
import { buildOgImage } from '~/lib/seo/url'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'
import { listCategoriesQueryOpts } from '~/queries/category'
import { listLibraryPagesQueryOpts } from '~/queries/meme'
import { buildLibraryDescription } from '~/routes/_public__root/memes/-lib/library'
import { MemesLibraryPage } from '~/routes/_public__root/memes/_library/-components/memes-library-page'
import { markdownMiddleware } from '~/server/seo/markdown.middleware'

const findLegacySort = (slug: string) => {
  return Object.entries(LEGACY_SORT_CATEGORY_SLUGS).find(([legacySlug]) => {
    return legacySlug === slug
  })?.[1]
}

export const Route = createFileRoute(
  '/_public__root/memes/_library/category/$slug'
)({
  server: { middleware: [markdownMiddleware] },
  validateSearch: MEMES_SEARCH_SCHEMA,
  loaderDeps: ({ search }) => {
    return { query: search.query, page: search.page, sort: search.sort }
  },
  beforeLoad: ({ params, search }) => {
    const legacySort = findLegacySort(params.slug)

    if (legacySort) {
      throw redirect({
        to: '/memes/category/$slug',
        params: { slug: ALL_CATEGORY_SLUG },
        search: {
          ...search,
          sort: legacySort === 'trending' ? undefined : legacySort
        },
        replace: true,
        statusCode: HTTP_STATUS.PERMANENT_REDIRECT
      })
    }
  },
  loader: async ({ context, params, deps }) => {
    const categories = await context.queryClient.query({
      ...listCategoriesQueryOpts(getLocale()),
      staleTime: 'static'
    })
    const isAllCategory = params.slug === ALL_CATEGORY_SLUG
    const category = categories.find((item) => {
      return item.slug === params.slug
    })

    if (!isAllCategory && !category) {
      throw notFound()
    }

    const firstPageNumber = deps.page ?? 1
    const memesPages = await context.queryClient.infiniteQuery(
      listLibraryPagesQueryOpts({
        slug: params.slug,
        query: deps.query,
        sort: deps.sort,
        page: firstPageNumber
      })
    )
    const firstPage = memesPages.pages[0]
    const firstPageMemes = firstPage?.memes ?? []
    const isEmpty = firstPageMemes.length === 0

    if (isEmpty && firstPageNumber > 1) {
      throw notFound()
    }

    return {
      category,
      isEmpty,
      jsonLd: getBreadcrumbJsonLd([buildCategoryCrumb(category)]),
      description: buildLibraryDescription({
        categoryTitle: category?.title,
        count: category ? category.memeCount : (firstPage?.total ?? 0),
        exampleTitles: firstPageMemes.map((meme) => {
          return meme.title
        }),
        locale: getLocale()
      })
    }
  },
  scripts: renderJsonLdScripts,
  head: ({ loaderData, match }) => {
    const category = loaderData?.category
    const locale = getLocale()
    const isSearch = Boolean(match.search.query)
    const pageSuffix =
      match.search.page && match.search.page > 1
        ? `?page=${match.search.page}`
        : ''
    const ogTitle = category?.title ?? m.meme_seo_library_title()

    const categoryPathname = buildCategoryPathname(
      category?.slug ?? ALL_CATEGORY_SLUG
    )

    return buildSeo({
      title: category
        ? m.meme_seo_category_title({ title: category.title })
        : ogTitle,
      pathname: `${categoryPathname}${pageSuffix}`,
      markdownPathname: categoryPathname,
      description: loaderData?.description,
      noindex: isSearch || loaderData?.isEmpty,
      keywords: category?.keywords.join(', '),
      image: buildOgImage(
        {
          type: 'category',
          title: ogTitle,
          subtitle: category
            ? m.meme_seo_category_description({ title: category.title })
            : m.meme_seo_library_description(),
          locale
        },
        ogTitle
      )
    })
  },
  component: MemesLibraryPage
})
