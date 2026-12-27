import { createFileRoute } from '@tanstack/react-router'
import { db } from '~/db/client.server'
import { MemeProposalStatus } from '~/db/enums'
import { requireRelated } from '~/db/require-related.server'
import { CONTACT_EMAIL } from '~/emails/constants'
import { PendingProposalsReminderEmail } from '~/emails/pending-proposals-reminder-email'
import { formatDate, truncateToUtcDay } from '~/helpers/date'
import { cronLogger } from '~/lib/logger'
import { buildCronHandler } from '~/server/http/cron-handler.server'
import { sendEmail } from '~/server/platforms/resend.server'

const log = cronLogger.child({ job: 'pending-proposals-reminder' })

const SUBJECT = 'Petit Meme — Propositions en attente'

const LONG_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric'
}

const runPendingProposalsReminder = async () => {
  const proposals = await db.orm.public.MemeProposal.where({
    status: MemeProposalStatus.PENDING
  })
    .select('id', 'title', 'createdAt')
    .include('user', (user) => {
      return user.select('name')
    })
    .orderBy((proposal) => {
      return proposal.createdAt.asc()
    })
    .all()

  if (proposals.length === 0) {
    log.info('No pending proposals')

    return { sent: false, count: 0 }
  }

  const emailProposals = proposals.map((proposal) => {
    return {
      id: proposal.id,
      title: proposal.title,
      userName: requireRelated(proposal, 'user').user.name,
      createdAt: formatDate(proposal.createdAt, 'fr', LONG_DATE_OPTIONS)
    }
  })

  const isSent = await sendEmail({
    to: CONTACT_EMAIL,
    subject: SUBJECT,
    react: PendingProposalsReminderEmail({ proposals: emailProposals }),
    idempotencyKey: `pending-proposals-reminder/${truncateToUtcDay(new Date()).toISOString()}`
  })

  if (!isSent) {
    log.error('Failed to send reminder email')

    return { sent: false, count: proposals.length }
  }

  log.info({ count: proposals.length }, 'Sent pending proposals reminder')

  return { sent: true, count: proposals.length }
}

export const Route = createFileRoute('/api/cron/pending-proposals-reminder')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: runPendingProposalsReminder
      })
    }
  }
})
