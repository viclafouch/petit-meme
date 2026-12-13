import { createFileRoute } from '@tanstack/react-router'
import {
  OEMBED_ENDPOINT_PATHNAME,
  OG_ENDPOINT_PATHNAME,
  SITEMAP_INDEX_PATHNAME
} from '~/constants/seo'
import { websiteOrigin } from '~/lib/seo/url'

const NON_CANONICAL_LIBRARY_PARAMS = ['query', 'sort'] as const

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () => {
        const robots = [
          'User-agent: *',
          'Allow: /',
          'Disallow: /admin/',
          ...NON_CANONICAL_LIBRARY_PARAMS.flatMap((param) => {
            return [`Disallow: /*?${param}=`, `Disallow: /*&${param}=`]
          }),
          `Allow: ${OG_ENDPOINT_PATHNAME}`,
          `Allow: ${OEMBED_ENDPOINT_PATHNAME}`,
          'Disallow: /api/',
          '',
          `Sitemap: ${websiteOrigin}${SITEMAP_INDEX_PATHNAME}`
        ].join('\n')

        return new Response(robots, {
          headers: {
            'Content-Type': 'text/plain'
          }
        })
      }
    }
  }
})
