import { createServerOnlyFn } from '@tanstack/react-start'
import { waitUntil } from '@vercel/functions'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import type {
  ActivityEventType,
  MemeExportFormat
} from '~/db/generated/prisma/enums'
import { extractClientCountry, extractClientIp } from '~/helpers/request'
import type { SessionUser } from '~/helpers/role'
import { captureWithFeature } from '~/lib/sentry'

type ActivityActor = Pick<SessionUser, 'id'>

type RecordActivityEventParams = {
  type: ActivityEventType
  actor?: ActivityActor
  headers?: Headers
  memeId?: string
  dedupKey?: string
  metadata?: Prisma.InputJsonValue
  format?: MemeExportFormat
}

const createActivityEvent = async (
  activityEvent: Prisma.ActivityEventCreateManyInput
) => {
  try {
    await prismaClient.activityEvent.createMany({
      data: [activityEvent],
      skipDuplicates: true
    })
  } catch (error) {
    captureWithFeature(error, 'activity-event')
  }
}

const toActivityEvent = ({
  type,
  actor,
  headers,
  memeId,
  dedupKey,
  metadata,
  format
}: RecordActivityEventParams): Prisma.ActivityEventCreateManyInput => {
  return {
    type,
    userId: actor?.id,
    memeId,
    dedupKey,
    metadata,
    format,
    ipAddress: headers ? extractClientIp(headers) : undefined,
    country: headers ? extractClientCountry(headers) : undefined,
    userAgent: headers?.get('user-agent') ?? undefined
  }
}

export const recordActivityEvent = createServerOnlyFn(
  (params: RecordActivityEventParams) => {
    waitUntil(createActivityEvent(toActivityEvent(params)))
  }
)

export const recordActivityEventNow = createServerOnlyFn(
  (params: RecordActivityEventParams) => {
    return createActivityEvent(toActivityEvent(params))
  }
)
