import { createFileRoute } from '@tanstack/react-router'
import { buildCategoryPathname } from '~/helpers/pathname'
import { buildMarkdownResponse } from '~/server/seo/markdown-response.server'

export const Route = createFileRoute('/memes/category/{$slug}.md')({
  server: {
    handlers: {
      GET: ({ params }) => {
        return buildMarkdownResponse(buildCategoryPathname(params.slug))
      }
    }
  }
})
