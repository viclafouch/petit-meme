import { describe, expect, it, vi } from 'vitest'
import { waitUntil } from '@vercel/functions'
import { storeUser } from '~/db/__tests__/rows.fakes'
import { db } from '~/db/client.server'
import { logAuditAction } from '~/server/admin/audit/audit.server'

vi.mock(import('@vercel/functions'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    waitUntil: vi.fn<typeof waitUntil>()
  }
})

describe('logAuditAction', () => {
  it('should keep the function open until the line is written', async () => {
    vi.mocked(waitUntil).mockReset()
    const admin = await storeUser()
    const auditLine = {
      action: 'ban',
      actingAdminId: admin.id,
      targetId: 'user-id',
      targetType: 'user'
    } as const

    logAuditAction(auditLine)

    expect(waitUntil).toHaveBeenCalledExactlyOnceWith(expect.any(Promise))

    await vi.mocked(waitUntil).mock.calls[0]?.[0]

    expect(
      await db.orm.public.AdminAuditLog.select(
        'action',
        'actingAdminId',
        'targetId',
        'targetType'
      ).all()
    ).toStrictEqual([auditLine])
  })
})
