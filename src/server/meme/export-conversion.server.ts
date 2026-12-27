import { getRequest } from '@tanstack/react-start/server'
import { waitUntil } from '@vercel/functions'
import type { MemeDerivedFormat } from '~/constants/bunny'
import type { MemeExportMode } from '~/constants/meme'
import { getLocale } from '~/paraglide/runtime'
import { findCachedSession } from '~/server/auth/auth.server'
import {
  getAlgoliaInsightsClient,
  readConsentedAlgoliaUserToken,
  resolveAlgoliaIndexName,
  safeAlgoliaOp
} from '~/server/platforms/algolia.server'

const EXPORT_CONVERSION_EVENT_NAMES = {
  download: { mp4: 'Meme MP4 Downloaded', mp3: 'Meme MP3 Downloaded' },
  share: { mp4: 'Meme MP4 Shared', mp3: 'Meme MP3 Shared' }
} as const satisfies Record<MemeExportMode, Record<MemeDerivedFormat, string>>

type RecordExportConversionParams = {
  memeId: string
  deliveredMode: MemeExportMode
  format: MemeDerivedFormat
  queryID?: string
}

export const recordExportConversion = ({
  memeId,
  deliveredMode,
  format,
  queryID
}: RecordExportConversionParams) => {
  const userToken = readConsentedAlgoliaUserToken()

  if (!userToken) {
    return
  }

  const index = resolveAlgoliaIndexName(getLocale())
  const { headers } = getRequest()

  const pushConversion = async () => {
    const session = await findCachedSession(headers)

    return getAlgoliaInsightsClient().pushEvents({
      events: [
        {
          eventType: 'conversion',
          eventName: EXPORT_CONVERSION_EVENT_NAMES[deliveredMode][format],
          index,
          objectIDs: [memeId],
          userToken,
          authenticatedUserToken: session?.user.id,
          ...(queryID ? { queryID } : {})
        }
      ]
    })
  }

  waitUntil(safeAlgoliaOp(pushConversion()))
}
