import type { MemeDerivedFormat } from '~/constants/bunny'
import type {
  MemeExportMode,
  MemeExportSource,
  MemeWithVideo
} from '~/constants/meme'
import {
  sendConversionEvent,
  type ConversionEventName,
  type InsightsTracking
} from '~/lib/algolia-insights'
import {
  downloadBlob,
  matchIsBlobShareable,
  shareBlob,
  shareBlobOrThrow
} from '~/lib/download'
import { lowPriorityServerFnFetch } from '~/lib/server-fn-fetch'
import {
  getMemeExportFile,
  recordMemeExport
} from '~/server/meme/meme.functions'

export type ExportableMeme = Pick<MemeWithVideo, 'id' | 'title'>

const EXPORT_CONVERSION_EVENT_NAMES = {
  download: { mp4: 'Meme MP4 Downloaded', mp3: 'Meme MP3 Downloaded' },
  share: { mp4: 'Meme MP4 Shared', mp3: 'Meme MP3 Shared' }
} as const satisfies Record<
  MemeExportMode,
  Record<MemeDerivedFormat, ConversionEventName>
>

type MemeExportParams = {
  meme: ExportableMeme
  mode: MemeExportMode
  format: MemeDerivedFormat
  source: MemeExportSource
}

const fetchMemeExport = async ({
  meme,
  mode,
  format,
  source
}: MemeExportParams) => {
  const response = await getMemeExportFile({
    data: { memeId: meme.id, mode, format, source }
  })

  return response.blob()
}

type ExportMemeParams = MemeExportParams & {
  tracking: InsightsTracking
  onFileRequested?: (filePromise: Promise<Blob>) => void
}

type DeliverMemeBlobParams = {
  blob: Blob
  title: string
  mode: MemeExportMode
  format: MemeDerivedFormat
  shareErrors?: 'capture' | 'throw'
}

export const deliverMemeBlob = async ({
  blob,
  title,
  mode,
  format,
  shareErrors = 'capture'
}: DeliverMemeBlobParams): Promise<MemeExportMode | null> => {
  if (mode === 'share' && matchIsBlobShareable(blob, title, format)) {
    const share = shareErrors === 'throw' ? shareBlobOrThrow : shareBlob
    const wasShared = await share(blob, title, format)

    return wasShared ? 'share' : null
  }

  downloadBlob(blob, `${title}.${format}`)

  return 'download'
}

export const exportMeme = async ({
  meme,
  mode,
  format,
  source,
  tracking,
  onFileRequested
}: ExportMemeParams) => {
  const filePromise = fetchMemeExport({ meme, mode, format, source })

  onFileRequested?.(filePromise)

  const deliveredMode = await deliverMemeBlob({
    blob: await filePromise,
    title: meme.title,
    mode,
    format
  })

  if (deliveredMode === null) {
    return false
  }

  void recordMemeExport({
    data: { memeId: meme.id, action: mode },
    fetch: lowPriorityServerFnFetch
  })
  sendConversionEvent({
    eventName: EXPORT_CONVERSION_EVENT_NAMES[deliveredMode][format],
    objectID: meme.id,
    ...tracking
  })

  return true
}
