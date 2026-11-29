import { HTTP_STATUS } from '~/constants/http'
import { serverEnv } from '~/env/server.server'
import type { cronLogger } from '~/lib/logger'
import { verifyCronSecret } from '~/server/auth/cron-auth.server'

type BuildCronHandlerParams = {
  log: typeof cronLogger
  run: () => Promise<Record<string, unknown>>
}

export const buildCronHandler = ({ log, run }: BuildCronHandlerParams) => {
  return async ({ request }: { request: Request }) => {
    const authError = verifyCronSecret({
      request,
      secret: serverEnv.CRON_SECRET
    })

    if (authError) {
      return authError
    }

    try {
      const result = await run()

      return Response.json({ success: true, ...result })
    } catch (error) {
      log.error({ error }, 'Cron failed')

      return Response.json(
        { success: false, error: 'Internal error' },
        { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
      )
    }
  }
}
