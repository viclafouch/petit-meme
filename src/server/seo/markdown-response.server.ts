import {
  applyMarkdownHeaders,
  createNotFoundResponse
} from '@vercel/agent-readability'
import { MARKDOWN_MEDIA_TYPE, UNCACHED_CDN_HEADERS } from '~/constants/http'
import {
  renderMarkdownPage,
  renderNotFoundPage
} from '~/server/seo/markdown-pages.server'

const SO_A_WITHDRAWN_MEME_LEAVES_AT_ONCE = UNCACHED_CDN_HEADERS

const MARKDOWN_HEADERS = {
  ...SO_A_WITHDRAWN_MEME_LEAVES_AT_ONCE,
  'Content-Type': `${MARKDOWN_MEDIA_TYPE}; charset=utf-8`
}

export const buildMarkdownResponse = async (pathname: string) => {
  const page = await renderMarkdownPage(pathname)

  if (!page) {
    return createNotFoundResponse(pathname, {
      markdown: renderNotFoundPage(),
      headers: SO_A_WITHDRAWN_MEME_LEAVES_AT_ONCE
    })
  }

  const headers = applyMarkdownHeaders(new Headers(MARKDOWN_HEADERS), {
    canonicalUrl: page.url
  })

  return new Response(page.markdown, { headers })
}
