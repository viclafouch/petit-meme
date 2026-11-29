import { createFileRoute } from '@tanstack/react-router'
import { SUB_SITEMAP_PATHNAMES } from '~/constants/seo'
import { ONE_DAY_IN_SECONDS } from '~/constants/time'
import { websiteOrigin } from '~/lib/seo/url'
import { buildSitemapResponse } from '~/server/seo/sitemap.server'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () => {
        const entries = SUB_SITEMAP_PATHNAMES.map((pathname) => {
          return [
            '  <sitemap>',
            `    <loc>${websiteOrigin}${pathname}</loc>`,
            '  </sitemap>'
          ].join('\n')
        }).join('\n')

        const sitemapIndex = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          entries,
          '</sitemapindex>'
        ].join('\n')

        return buildSitemapResponse({
          body: sitemapIndex,
          maxAge: ONE_DAY_IN_SECONDS
        })
      }
    }
  }
})
