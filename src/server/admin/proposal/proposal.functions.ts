import { z } from 'zod'
import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import {
  USER_EMAIL_RECIPIENT_FIELDS,
  USER_PREVIEW_FIELDS
} from '~/constants/user'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { MemeProposalStatus, type UserLocale } from '~/db/enums'
import { requireRelated, type WithRelated } from '~/db/require-related.server'
import { ProposalApprovedEmail } from '~/emails/proposal-approved-email'
import { ProposalRejectedEmail } from '~/emails/proposal-rejected-email'
import { emailSubjects } from '~/emails/subjects'
import { proposalLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import { logAuditAction } from '~/server/admin/audit/audit.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { throwNotFound, throwUnprocessable } from '~/server/http/http.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'

const ADMIN_NOTE_MAX_LENGTH = 500

const PROPOSALS_DISPLAYED_COUNT = 200

const buildLatestProposals = createServerOnlyFn(
  (status: MemeProposalStatus | undefined) => {
    return db.orm.public.MemeProposal.with((proposals) => {
      return status !== undefined && proposals.where({ status })
    })
      .select(
        'id',
        'title',
        'url',
        'urlType',
        'contentLocale',
        'status',
        'adminNote',
        'memeId',
        'createdAt'
      )
      .include('user', (user) => {
        return user.select(...USER_PREVIEW_FIELDS)
      })
      .orderBy((proposal) => {
        return proposal.createdAt.desc()
      })
      .limit(PROPOSALS_DISPLAYED_COUNT)
  }
)

export type AdminProposal = WithRelated<
  ResultType<ReturnType<typeof buildLatestProposals>>,
  'user'
>

const ADMIN_PROPOSAL_STATUS_FILTER_SCHEMA = z
  .enum(MemeProposalStatus)
  .optional()

export const listAdminProposals = createServerFn({ method: 'GET' })
  .validator((data) => {
    return ADMIN_PROPOSAL_STATUS_FILTER_SCHEMA.parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: statusFilter }) => {
    try {
      const [proposals, countsByStatus] = await Promise.all([
        buildLatestProposals(statusFilter).all(),
        db.orm.public.MemeProposal.groupBy('status').aggregate((aggregate) => {
          return { total: aggregate.count() }
        })
      ])

      const statusCounts: Record<MemeProposalStatus, number> = {
        [MemeProposalStatus.PENDING]: 0,
        [MemeProposalStatus.APPROVED]: 0,
        [MemeProposalStatus.REJECTED]: 0
      }

      for (const row of countsByStatus) {
        statusCounts[row.status] = row.total
      }

      return {
        proposals: proposals.map((proposal) => {
          return requireRelated(proposal, 'user')
        }),
        statusCounts
      }
    } catch (error) {
      captureWithFeature(error, 'admin-submission')
      throw error
    }
  })

const throwProposalNotFound = () => {
  return throwNotFound('Proposition introuvable')
}

const UPDATE_PROPOSAL_STATUS_SCHEMA = z.discriminatedUnion('status', [
  z.object({
    proposalId: z.string(),
    status: z.literal(MemeProposalStatus.APPROVED),
    memeId: z.string()
  }),
  z.object({
    proposalId: z.string(),
    status: z.literal(MemeProposalStatus.REJECTED),
    adminNote: z.string().max(ADMIN_NOTE_MAX_LENGTH).optional()
  })
])

type ProposalStatusUpdate = z.infer<typeof UPDATE_PROPOSAL_STATUS_SCHEMA>

type SettledProposal = {
  title: string
  user: { name: string; locale: UserLocale }
}

const buildProposalSettledEmail = (
  update: ProposalStatusUpdate,
  { title, user }: SettledProposal
) => {
  if (update.status === MemeProposalStatus.APPROVED) {
    return {
      subject: emailSubjects[user.locale].proposalApproved,
      react: ProposalApprovedEmail({
        username: user.name,
        memeTitle: title,
        memeId: update.memeId,
        locale: user.locale
      }),
      logMessage: 'Sending proposal approved email'
    }
  }

  return {
    subject: emailSubjects[user.locale].proposalRejected,
    react: ProposalRejectedEmail({
      username: user.name,
      memeTitle: title,
      locale: user.locale
    }),
    logMessage: 'Sending proposal rejected email'
  }
}

export const updateProposalStatus = createServerFn({ method: 'POST' })
  .validator((data) => {
    return UPDATE_PROPOSAL_STATUS_SCHEMA.parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data, context }) => {
    const proposal = await db.transaction(async (transaction) => {
      const found = await transaction.orm.public.MemeProposal.whereUnique({
        id: data.proposalId
      })
        .select('id', 'status', 'title', 'userId')
        .include('user', (user) => {
          return user.select(...USER_EMAIL_RECIPIENT_FIELDS)
        })
        .first()

      if (!found) {
        return throwProposalNotFound()
      }

      if (found.status !== MemeProposalStatus.PENDING) {
        return throwUnprocessable(
          'Seule une proposition en attente peut être modifiée'
        )
      }

      try {
        await transaction.orm.public.MemeProposal.where({
          id: data.proposalId
        }).updateAndCount(
          data.status === MemeProposalStatus.APPROVED
            ? { status: MemeProposalStatus.APPROVED, memeId: data.memeId }
            : {
                status: MemeProposalStatus.REJECTED,
                adminNote: data.adminNote ?? null
              }
        )
      } catch (error) {
        captureWithFeature(error, 'admin-submission')
        throw error
      }

      return requireRelated(found, 'user')
    })

    sendEmailInBackground({
      to: proposal.user.email,
      ...buildProposalSettledEmail(data, proposal)
    })

    void logAuditAction({
      action: 'status_change',
      actingAdminId: context.user.id,
      targetId: proposal.id,
      targetType: 'proposal',
      metadata: {
        title: proposal.title,
        from: MemeProposalStatus.PENDING,
        to: data.status
      }
    })

    proposalLogger.info(
      {
        proposalId: proposal.id,
        status: data.status,
        adminId: context.user.id
      },
      `Proposal ${data.status.toLowerCase()}`
    )

    return { success: true }
  })

export const deleteProposal = createServerFn({ method: 'POST' })
  .validator(z.string())
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: proposalId, context }) => {
    const proposal = await db.orm.public.MemeProposal.where({ id: proposalId })
      .select('id', 'title')
      .deleteFirst()
      .catch((error: unknown) => {
        captureWithFeature(error, 'admin-submission')
        throw error
      })

    if (!proposal) {
      return throwProposalNotFound()
    }

    void logAuditAction({
      action: 'delete',
      actingAdminId: context.user.id,
      targetId: proposal.id,
      targetType: 'proposal',
      metadata: { title: proposal.title }
    })

    proposalLogger.info(
      { proposalId: proposal.id, adminId: context.user.id },
      'Proposal deleted'
    )

    return { success: true }
  })

export const countAdminPendingProposals = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(async () => {
    return countRows(
      db.orm.public.MemeProposal.where({ status: MemeProposalStatus.PENDING })
    )
  })
