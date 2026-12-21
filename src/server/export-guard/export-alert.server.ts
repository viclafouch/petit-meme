import { CONTACT_EMAIL } from '~/emails/constants'
import { UNUSUAL_EXPORTS_HEADING } from '~/emails/subjects'
import { UnusualExportsEmail } from '~/emails/unusual-exports-email'
import { matchIsProductionDeployment } from '~/env/server.server'
import type { SessionUser } from '~/helpers/role'
import { buildUrl } from '~/lib/seo/url'
import { sendEmailInBackground } from '~/server/platforms/resend.server'

type AlertCreatorOfUnusualDayParams = {
  user: Pick<SessionUser, 'id' | 'name'> | undefined
  ip: string
  requester: string
  dayStartedAt: Date
  dayCount: number
}

export const alertCreatorOfUnusualDay = ({
  user,
  ip,
  requester,
  dayStartedAt,
  dayCount
}: AlertCreatorOfUnusualDayParams) => {
  if (!matchIsProductionDeployment()) {
    return
  }

  sendEmailInBackground({
    to: CONTACT_EMAIL,
    subject: UNUSUAL_EXPORTS_HEADING,
    react: UnusualExportsEmail({
      requesterName: user ? user.name : `Visiteur ${ip}`,
      exportCount: dayCount,
      adminUrl: buildUrl(
        user
          ? `/admin/users/${user.id}`
          : `/admin/activity/${encodeURIComponent(ip)}`
      )
    }),
    logMessage: 'Sending the unusual exports email',
    idempotencyKey: `unusual-exports/${requester}/${dayStartedAt.toISOString()}`
  })
}
