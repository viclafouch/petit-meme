import { createFileRoute } from '@tanstack/react-router'
import { buildMarkdownResponse } from '~/server/seo/markdown-response.server'

export const Route = createFileRoute('/index.md')({
  server: {
    handlers: {
      GET: () => {
        return buildMarkdownResponse('/')
      }
    }
  }
})
