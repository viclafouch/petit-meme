import { describe, expect, it, vi } from 'vitest'
import { waitUntil } from '@vercel/functions'
import { resolveLikePrisma } from '~/db/__tests__/prisma.fakes'
import { prismaClient } from '~/db/client.server'
import { logAuditAction } from '~/server/admin/audit/audit.server'

vi.mock(import('@vercel/functions'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    waitUntil: vi.fn<typeof waitUntil>()
  }
})

describe('logAuditAction', () => {
  it('should keep the function open until the line is written', () => {
    vi.mocked(waitUntil).mockReset()
    const createLine = vi
      .spyOn(prismaClient.adminAuditLog, 'create')
      .mockReturnValue(resolveLikePrisma({}))

    logAuditAction({
      action: 'ban',
      actingAdminId: 'admin-id',
      targetId: 'user-id',
      targetType: 'user'
    })

    expect(createLine).toHaveBeenCalledTimes(1)
    expect(waitUntil).toHaveBeenCalledExactlyOnceWith(expect.any(Promise))
  })
})
