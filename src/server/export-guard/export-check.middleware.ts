import { createMiddleware } from '@tanstack/react-start'
import { sendAfterExportCheck } from '~/lib/export-check'

export const exportCheckMiddleware = createMiddleware({
  type: 'function'
}).client(({ next }) => {
  return sendAfterExportCheck(() => {
    return next()
  })
})
