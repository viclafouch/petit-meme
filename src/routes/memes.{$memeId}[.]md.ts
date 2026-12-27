import { createFileRoute } from '@tanstack/react-router'
import { buildMemePathname } from '~/helpers/pathname'
import { buildMarkdownResponse } from '~/server/seo/markdown-response.server'

export const Route = createFileRoute('/memes/{$memeId}.md')({
  server: {
    handlers: {
      GET: ({ params }) => {
        return buildMarkdownResponse(buildMemePathname(params.memeId))
      }
    }
  }
})
