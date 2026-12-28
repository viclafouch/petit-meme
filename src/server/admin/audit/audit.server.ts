import { z } from 'zod'
import { waitUntil } from '@vercel/functions'
import { prismaClient } from '~/db/client.server'
import { adminLogger } from '~/lib/logger'

export type AuditAction =
  | 'create'
  | 'edit'
  | 'delete'
  | 'ban'
  | 'unban'
  | 'status_change'
  | 'watermark_upload'
  | 'premium_grant'
  | 'premium_revoke'
  | 'x_payment'

type AuditTargetType = 'category' | 'meme' | 'proposal' | 'user'

export const X_PAYMENT_ACTION = 'x_payment' satisfies AuditAction

export const AUDIT_METADATA_SCHEMA = z
  .object({
    title: z.string(),
    slug: z.string(),
    banReason: z.string(),
    from: z.string(),
    to: z.string(),
    source: z.string()
  })
  .partial()

export type AuditMetadata = z.infer<typeof AUDIT_METADATA_SCHEMA>

type LogAuditActionParams = {
  action: AuditAction
  actingAdminId: string
  targetId: string
  targetType: AuditTargetType
  metadata?: AuditMetadata
}

const createAuditLine = async ({
  action,
  actingAdminId,
  targetId,
  targetType,
  metadata
}: LogAuditActionParams) => {
  try {
    await prismaClient.adminAuditLog.create({
      data: {
        action,
        actingAdminId,
        targetId,
        targetType,
        metadata: metadata ?? {}
      }
    })
  } catch (error) {
    adminLogger.error(
      { error, action, actingAdminId, targetId, targetType },
      'Failed to write audit log'
    )
  }
}

export const logAuditAction = (params: LogAuditActionParams) => {
  waitUntil(createAuditLine(params))
}
