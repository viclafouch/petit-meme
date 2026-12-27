import { createFileRoute } from '@tanstack/react-router'
import { CDN_CACHE_CONTROL_HEADER } from '~/constants/http'
import { ONE_HOUR_IN_SECONDS } from '~/constants/time'
import { renderLlmsTxt } from '~/server/seo/markdown-pages.server'

export const Route = createFileRoute('/llms.txt')({
  server: {
    handlers: {
      GET: async () => {
        return new Response(await renderLlmsTxt(), {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            [CDN_CACHE_CONTROL_HEADER]: `max-age=${ONE_HOUR_IN_SECONDS}`
          }
        })
      }
    }
  }
})
