import { createMiddleware } from '@tanstack/react-start'
import {
  acceptsMarkdown,
  applyMarkdownHeaders
} from '@vercel/agent-readability'
import { deLocalizeUrl } from '~/paraglide/runtime'
import { matchHasMarkdownPage } from '~/server/seo/markdown-pages.server'
import { buildMarkdownResponse } from '~/server/seo/markdown-response.server'

export const markdownMiddleware = createMiddleware().server(
  async ({ next, request }) => {
    const { pathname, searchParams } = deLocalizeUrl(request.url)
    const hasMarkdown =
      matchHasMarkdownPage(pathname) && !searchParams.has('query')

    if (hasMarkdown && acceptsMarkdown(request)) {
      return buildMarkdownResponse(pathname)
    }

    const result = await next()
    applyMarkdownHeaders(result.response.headers)

    return result
  }
)
