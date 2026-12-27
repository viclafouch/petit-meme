import { and, or } from '@prisma/orm-postgres/orm-client'
import { createFileRoute } from '@tanstack/react-router'
import {
  ACTIVITY_IP_RETENTION_DAYS,
  ACTIVITY_RETENTION_DAYS
} from '~/constants/activity'
import {
  INACTIVITY_ANONYMIZATION_YEARS,
  LAST_ACTIVE_AT_TRACKING_START,
  UNVERIFIED_RETENTION_DAYS
} from '~/constants/auth'
import { STRIKE_MEMORY_MS } from '~/constants/export-guard'
import { DAY, DAYS_PER_YEAR } from '~/constants/time'
import { db } from '~/db/client.server'
import { cronLogger } from '~/lib/logger'
import { auth } from '~/server/auth/auth.server'
import { buildCronHandler } from '~/server/http/cron-handler.server'
import { unconfirmedSignUpFilter } from '~/server/user/user.server'

const log = cronLogger.child({ job: 'cleanup' })

const VERIFICATION_GRACE_PERIOD_MS = DAY
const VIEW_RETENTION_DAYS = 90
const ANALYTICS_RETENTION_DAYS = 365
const AUDIT_LOG_RETENTION_YEARS = 2
const SENT_EMAIL_RETENTION_DAYS = 35
const AUTH_RATE_RETENTION_MS = DAY
const MASKED_ID_LENGTH = 8

const maskId = (id: string) => {
  return id.slice(0, MASKED_ID_LENGTH)
}

const runRetentionCleanup = async () => {
  const now = new Date()

  const deletedSessions = await db.orm.public.Session.where(({ expiresAt }) => {
    return expiresAt.lt(now)
  }).deleteAndCount()

  log.info({ count: deletedSessions }, 'Deleted expired sessions')

  const deletedRecommendations = await db.orm.public.RecommendCache.where(
    ({ expiresAt }) => {
      return expiresAt.lt(now)
    }
  ).deleteAndCount()

  log.info({ count: deletedRecommendations }, 'Deleted expired recommendations')

  const verificationCutoff = new Date(
    now.getTime() - VERIFICATION_GRACE_PERIOD_MS
  )

  const deletedVerifications = await db.orm.public.Verification.where(
    ({ expiresAt }) => {
      return expiresAt.lt(verificationCutoff)
    }
  ).deleteAndCount()

  log.info({ count: deletedVerifications }, 'Deleted expired verifications')

  const viewCutoff = new Date(now.getTime() - VIEW_RETENTION_DAYS * DAY)

  const deletedViews = await db.orm.public.MemeViewDaily.where(({ day }) => {
    return day.lt(viewCutoff)
  }).deleteAndCount()

  log.info({ count: deletedViews }, 'Deleted old view records (90d)')

  const analyticsCutoff = new Date(
    now.getTime() - ANALYTICS_RETENTION_DAYS * DAY
  )

  const deletedGenerations = await db.orm.public.StudioGeneration.where(
    ({ createdAt }) => {
      return createdAt.lt(analyticsCutoff)
    }
  ).deleteAndCount()

  log.info(
    { count: deletedGenerations },
    'Deleted old studio generations (365d)'
  )

  const deletedActions = await db.orm.public.MemeActionDaily.where(
    ({ day }) => {
      return day.lt(analyticsCutoff)
    }
  ).deleteAndCount()

  log.info(
    { count: deletedActions },
    'Deleted old meme action daily records (365d)'
  )

  const deletedAiSearchLogs = await db.orm.public.AiSearchLog.where(
    ({ createdAt }) => {
      return createdAt.lt(analyticsCutoff)
    }
  ).deleteAndCount()

  log.info({ count: deletedAiSearchLogs }, 'Deleted old AI search logs (365d)')

  const sentEmailCutoff = new Date(
    now.getTime() - SENT_EMAIL_RETENTION_DAYS * DAY
  )

  const deletedSentEmails = await db.orm.public.SentEmail.where(
    ({ sentAt }) => {
      return sentAt.lt(sentEmailCutoff)
    }
  ).deleteAndCount()

  log.info({ count: deletedSentEmails }, 'Deleted old sent email keys (35d)')

  const exportRateCutoff = new Date(now.getTime() - STRIKE_MEMORY_MS)

  const deletedExportRates = await db.orm.public.ExportRate.where(
    ({ updatedAt }) => {
      return updatedAt.lt(exportRateCutoff)
    }
  ).deleteAndCount()

  log.info({ count: deletedExportRates }, 'Deleted quiet export rates (7d)')

  const deletedAuthRates = await db.orm.public.RateLimit.where(
    ({ lastRequest }) => {
      return lastRequest.lt(now.getTime() - AUTH_RATE_RETENTION_MS)
    }
  ).deleteAndCount()

  log.info({ count: deletedAuthRates }, 'Deleted quiet auth rates (1d)')

  const auditLogCutoff = new Date(
    now.getTime() - AUDIT_LOG_RETENTION_YEARS * DAYS_PER_YEAR * DAY
  )

  const deletedAuditLogs = await db.orm.public.AdminAuditLog.where(
    ({ createdAt }) => {
      return createdAt.lt(auditLogCutoff)
    }
  ).deleteAndCount()

  log.info({ count: deletedAuditLogs }, 'Deleted old audit logs (2y)')

  const activityCutoff = new Date(now.getTime() - ACTIVITY_RETENTION_DAYS * DAY)

  const deletedActivityEvents = await db.orm.public.ActivityEvent.where(
    ({ createdAt }) => {
      return createdAt.lt(activityCutoff)
    }
  ).deleteAndCount()

  log.info(
    { count: deletedActivityEvents },
    'Deleted old activity events (90d)'
  )

  const activityIpCutoff = new Date(
    now.getTime() - ACTIVITY_IP_RETENTION_DAYS * DAY
  )

  const anonymizedActivityEvents = await db.orm.public.ActivityEvent.where(
    ({ createdAt, ipAddress, dedupKey }) => {
      return and(
        createdAt.lt(activityIpCutoff),
        or(ipAddress.isNotNull(), dedupKey.isNotNull())
      )
    }
  ).updateAndCount({ ipAddress: null, country: null, dedupKey: null })

  log.info(
    { count: anonymizedActivityEvents },
    'Anonymized activity events (30d)'
  )

  const anonymizationCutoff = new Date(
    now.getTime() - INACTIVITY_ANONYMIZATION_YEARS * DAYS_PER_YEAR * DAY
  )

  const isTrackingOlderThanCutoff =
    LAST_ACTIVE_AT_TRACKING_START < anonymizationCutoff

  const anonymizedUsers = await db.orm.public.User.where({
    isAnonymized: false
  })
    .where(({ lastActiveAt, updatedAt }) => {
      const inactiveSinceLastActivity = lastActiveAt.lt(anonymizationCutoff)

      return isTrackingOlderThanCutoff
        ? or(
            inactiveSinceLastActivity,
            and(lastActiveAt.isNull(), updatedAt.lt(anonymizationCutoff))
          )
        : inactiveSinceLastActivity
    })
    .select('id')
    .updateAll((user, { fns }) => {
      return {
        name: 'Utilisateur supprimé',
        email:
          fns.raw`'deleted-' || LEFT(encode(sha256(CAST(${user.id} AS bytea)), 'hex'), 8) || '@anonymized.local'`.returns(
            'pg/text@1'
          ),
        image: null,
        providerAvatar: null,
        emailVerified: false,
        isAnonymized: true,
        lastActiveAt: null,
        updatedAt: now
      }
    })
  const anonymizedCount = anonymizedUsers.length

  for (const user of anonymizedUsers) {
    log.info({ userId: maskId(user.id) }, 'Anonymized user')
  }

  log.info({ anonymizedCount }, 'Anonymization completed')

  return {
    deletedSessions,
    deletedRecommendations,
    deletedVerifications,
    deletedViews,
    deletedGenerations,
    deletedActions,
    deletedAuditLogs,
    deletedAiSearchLogs,
    deletedSentEmails,
    deletedAuthRates,
    deletedActivityEvents,
    anonymizedActivityEvents,
    anonymizedCount
  }
}

const runUnverifiedCleanup = async () => {
  const cutoffDate = new Date(Date.now() - UNVERIFIED_RETENTION_DAYS * DAY)

  const abandonedSignUps = await db.orm.public.User.where(
    unconfirmedSignUpFilter
  )
    .where(({ createdAt, lastActiveAt }) => {
      return and(
        createdAt.lt(cutoffDate),
        or(lastActiveAt.isNull(), lastActiveAt.lt(cutoffDate))
      )
    })
    .select('id', 'email')
    .all()

  if (abandonedSignUps.length === 0) {
    log.info('No abandoned sign ups to clean up')

    return { deletedCount: 0, errorCount: 0 }
  }

  const userIds = abandonedSignUps.map((user) => {
    return user.id
  })

  const subscriptions = await db.orm.public.Subscription.where(
    ({ referenceId }) => {
      return referenceId.in(userIds)
    }
  )
    .select('referenceId')
    .all()

  const subscribedUserIds = new Set(
    subscriptions.map((subscription) => {
      return subscription.referenceId
    })
  )

  const deletableUsers = abandonedSignUps.filter((user) => {
    return !subscribedUserIds.has(user.id)
  })

  const { internalAdapter } = await auth.$context
  let deletedCount = 0
  let errorCount = 0

  for (const user of deletableUsers) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- each deletion calls Stripe and Resend through cleanupUserData, one account at a time
      await internalAdapter.deleteUser(user.id)
      log.info({ email: user.email }, 'Deleted abandoned sign up')
      deletedCount += 1
    } catch (error) {
      log.error({ error, email: user.email }, 'Failed to delete user')
      errorCount += 1
    }
  }

  log.info({ deletedCount, errorCount }, 'Unverified cleanup completed')

  return { deletedCount, errorCount }
}

export const Route = createFileRoute('/api/cron/cleanup')({
  server: {
    handlers: {
      GET: buildCronHandler({
        log,
        run: async () => {
          const retention = await runRetentionCleanup()
          const unverified = await runUnverifiedCleanup()

          return { retention, unverified }
        }
      })
    }
  }
})
