import { createFileRoute } from '@tanstack/react-router'
import { LEGAL_PAGE_SLUGS } from '~/constants/legal'
import { buildLegalPagePathname } from '~/helpers/pathname'
import {
  buildLocalizedEntries,
  buildSitemapResponse,
  type SitemapPage,
  wrapUrlset
} from '~/server/seo/sitemap.server'

const STATIC_PAGES = [
  { pathname: '/' },
  { pathname: '/pricing' },
  { pathname: '/reels' },
  { pathname: '/app' },
  { pathname: '/faq' },
  { pathname: '/submit' },
  { pathname: '/memes/ai-search' },
  ...LEGAL_PAGE_SLUGS.map((slug) => {
    return { pathname: buildLegalPagePathname(slug) }
  })
] as const satisfies readonly SitemapPage[]

export const Route = createFileRoute('/sitemap-static.xml')({
  server: {
    handlers: {
      GET: () => {
        return buildSitemapResponse({
          body: wrapUrlset(buildLocalizedEntries(STATIC_PAGES)),
          maxAge: 86_400
        })
      }
    }
  }
})
