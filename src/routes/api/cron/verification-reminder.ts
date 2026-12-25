import { createFileRoute } from '@tanstack/react-router'
import { cronLogger } from '~/lib/logger'
import { buildCronHandler } from '~/server/http/cron-handler.server'
import { runVerificationReminders } from '~/server/user/verification-reminder.server'

const log = cronLogger.child({ job: 'verification-reminder' })

export const Route = createFileRoute('/api/cron/verification-reminder')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: () => {
          return runVerificationReminders(new Date())
        }
      })
    }
  }
})
