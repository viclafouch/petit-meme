import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { findCachedSession } from '~/server/auth/auth.server'
import { findExportCapState } from '~/server/cap/cap.server'

export const getExportCapState = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { headers } = getRequest()
    const session = await findCachedSession(headers)

    return findExportCapState({ user: session?.user, headers })
  }
)
