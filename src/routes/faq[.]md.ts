import { createFileRoute } from '@tanstack/react-router'
import { buildMarkdownResponse } from '~/server/seo/markdown-response.server'

export const Route = createFileRoute('/faq.md')({
  server: {
    handlers: {
      GET: () => {
        return buildMarkdownResponse('/faq')
      }
    }
  }
})
