import { createFileRoute } from '@tanstack/react-router'
import { cronLogger } from '~/lib/logger'
import { runMemeFillNight } from '~/server/admin/ai-assist/meme-fill-night.server'
import { buildCronHandler } from '~/server/http/cron-handler.server'

const log = cronLogger.child({ job: 'ai-fill' })

export const Route = createFileRoute('/api/cron/ai-fill')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: async () => {
          const { isSent, digest } = await runMemeFillNight(new Date())
          const hasDigest =
            digest.readyDrafts.length > 0 || digest.failures.length > 0

          if (hasDigest && !isSent) {
            log.error('Failed to send the meme fill digest')
          }

          const summary = {
            isSent,
            readyDrafts: digest.readyDrafts.length,
            failures: digest.failures.length
          }

          log.info(summary, 'Meme fill night completed')

          return summary
        }
      })
    }
  }
})
