import { z } from 'zod'
import { lockUntilTransactionEnds } from '~/db/advisory-lock.server'
import { prismaClient } from '~/db/client.server'
import { truncateToUtcMonth } from '~/helpers/date'
import { X_PAYMENT_ACTION } from '~/server/admin/audit/audit.server'
import { TweetError } from '~/server/platforms/twitter.server'

const X_MONTHLY_BUDGET_USD = 5
const X_USD_PER_OBJECT = 0.005
const X_MAX_OBJECTS_PER_MONTH = Math.floor(
  X_MONTHLY_BUDGET_USD / X_USD_PER_OBJECT
)

const X_PAYMENT_SCHEMA = z.object({ objects: z.int().nonnegative() })

type PayForXObjectsParams = {
  count: number
  tweetUrl: string
  adminId: string
}

export const payForXObjects = async ({
  count,
  tweetUrl,
  adminId
}: PayForXObjectsParams) => {
  await prismaClient.$transaction(async (transaction) => {
    await lockUntilTransactionEnds(transaction, X_PAYMENT_ACTION)

    const payments = await transaction.adminAuditLog.findMany({
      where: {
        action: X_PAYMENT_ACTION,
        createdAt: { gte: truncateToUtcMonth(new Date()) }
      },
      select: { metadata: true }
    })
    const paidObjects = payments.reduce((total, { metadata }) => {
      return total + X_PAYMENT_SCHEMA.parse(metadata).objects
    }, 0)

    if (paidObjects + count > X_MAX_OBJECTS_PER_MONTH) {
      throw new TweetError('over-budget')
    }

    await transaction.adminAuditLog.create({
      data: {
        action: X_PAYMENT_ACTION,
        actingAdminId: adminId,
        targetId: tweetUrl,
        targetType: 'tweet',
        metadata: { objects: count }
      }
    })
  })
}
