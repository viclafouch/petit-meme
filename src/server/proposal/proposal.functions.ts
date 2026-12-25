import { createServerFn } from '@tanstack/react-start'
import { AppError, matchIsAppError } from '~/constants/error'
import { HTTP_STATUS } from '~/constants/http'
import {
  MEME_PROPOSAL_SCHEMA,
  MAX_PENDING_PROPOSALS
} from '~/constants/meme-proposal'
import { RATE_LIMIT_SUBMIT_MEME } from '~/constants/rate-limit'
import { lockUntilTransactionEnds } from '~/db/advisory-lock.server'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { matchIsUniqueViolation } from '~/db/database-error.server'
import { MemeProposalStatus, MemeProposalUrlType } from '~/db/enums'
import type { MemeProposal } from '~/db/types'
import { proposalLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import { userRequiredMiddleware } from '~/server/auth/auth.middleware'
import { throwWithStatus } from '~/server/http/http.server'
import {
  getTweetByUrl,
  TweetNoVideoError
} from '~/server/platforms/twitter.server'
import { createUserRateLimitMiddleware } from '~/server/rate-limit/rate-limit.middleware'

const USER_PROPOSAL_FIELDS = [
  'id',
  'title',
  'url',
  'urlType',
  'contentLocale',
  'status',
  'createdAt',
  'memeId'
] as const satisfies (keyof MemeProposal)[]

const USER_PROPOSALS_DISPLAYED_COUNT = 50

export const createProposal = createServerFn({ method: 'POST' })
  .validator((data) => {
    return MEME_PROPOSAL_SCHEMA.parse(data)
  })
  .middleware([createUserRateLimitMiddleware(RATE_LIMIT_SUBMIT_MEME)])
  .handler(async ({ data, context }) => {
    const userId = context.user.id

    if (data.urlType === MemeProposalUrlType.TWEET) {
      try {
        await getTweetByUrl(data.url)
      } catch (error) {
        proposalLogger.warn(
          { userId, url: data.url, error },
          'Tweet video verification failed'
        )
        const isTweetNoVideo = error instanceof TweetNoVideoError

        return throwWithStatus(
          HTTP_STATUS.UNPROCESSABLE_CONTENT,
          new AppError(
            isTweetNoVideo ? 'tweet_no_video' : 'tweet_verification_failed',
            {
              code: isTweetNoVideo
                ? 'TWEET_NO_VIDEO'
                : 'TWEET_VERIFICATION_FAILED'
            }
          )
        )
      }
    }

    try {
      const proposal = await db.transaction(async (transaction) => {
        await lockUntilTransactionEnds(transaction, `meme-proposal:${userId}`)

        const pendingCount = await countRows(
          transaction.orm.public.MemeProposal.where({
            userId,
            status: MemeProposalStatus.PENDING
          })
        )

        if (pendingCount >= MAX_PENDING_PROPOSALS) {
          proposalLogger.warn(
            { userId, pendingCount },
            'Proposal limit reached'
          )
          return throwWithStatus(
            HTTP_STATUS.UNPROCESSABLE_CONTENT,
            new AppError('proposal_limit_reached', {
              code: 'PROPOSAL_LIMIT_REACHED'
            })
          )
        }

        return transaction.orm.public.MemeProposal.select(
          ...USER_PROPOSAL_FIELDS
        ).create({
          userId,
          title: data.title,
          url: data.url,
          urlType: data.urlType,
          contentLocale: data.contentLocale
        })
      })

      proposalLogger.info(
        { userId, proposalId: proposal.id, urlType: data.urlType },
        'Meme proposal created'
      )

      return proposal
    } catch (error) {
      if (matchIsAppError(error)) {
        throw error
      }

      if (matchIsUniqueViolation(error)) {
        proposalLogger.warn(
          { userId, url: data.url },
          'Duplicate URL submitted'
        )
        return throwWithStatus(
          HTTP_STATUS.CONFLICT,
          new AppError('duplicate_url', { code: 'DUPLICATE_URL' })
        )
      }

      captureWithFeature(error, 'meme-submission')
      throw error
    }
  })

export const listUserProposals = createServerFn({ method: 'GET' })
  .middleware([userRequiredMiddleware])
  .handler(async ({ context }) => {
    const userId = context.user.id

    try {
      const [proposals, pendingCount] = await Promise.all([
        db.orm.public.MemeProposal.where({ userId })
          .select(...USER_PROPOSAL_FIELDS)
          .orderBy((proposal) => {
            return proposal.createdAt.desc()
          })
          .limit(USER_PROPOSALS_DISPLAYED_COUNT)
          .all(),
        countRows(
          db.orm.public.MemeProposal.where({
            userId,
            status: MemeProposalStatus.PENDING
          })
        )
      ])

      return { proposals, pendingCount }
    } catch (error) {
      captureWithFeature(error, 'meme-submission')
      throw error
    }
  })
