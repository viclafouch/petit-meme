import { createFileRoute } from '@tanstack/react-router'
import type { FileRouteTypes } from '~/routeTree.gen'
import {
  buildLocalizedEntries,
  buildSitemapResponse,
  type SitemapPage,
  wrapUrlset
} from '~/server/seo/sitemap.server'

type PageOfTheSite = Exclude<
  FileRouteTypes['to'],
  | `/admin${string}`
  | `/api/${string}`
  | `${string}$${string}`
  | `${string}.${'json' | 'md' | 'txt' | 'xml'}`
>

const IS_IN_SITEMAP = {
  '/': true,
  '/pricing': true,
  '/reels': true,
  '/app': true,
  '/faq': true,
  '/submit': true,
  '/memes/ai-search': true,
  '/terms-of-use': true,
  '/privacy': true,
  '/mentions-legales': true,
  '/dmca': true,
  '/memes': false,
  '/memes/bookmarks': false,
  '/memes/search': false,
  '/bookmarks': false,
  '/random': false,
  '/settings': false,
  '/checkout/success': false,
  '/password/create-new': false,
  '/password/reset': false,
  '/verify-email': false,
  '/health': false,
  '/offline': false
} as const satisfies Record<PageOfTheSite, boolean>

const STATIC_PAGES = Object.entries(IS_IN_SITEMAP).flatMap(
  ([pathname, isInSitemap]): SitemapPage[] => {
    return isInSitemap ? [{ pathname }] : []
  }
)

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
