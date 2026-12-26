import type { MemeDerivedFormat } from '~/constants/bunny'
import type { MemeExportMode, MemeWithVideo } from '~/constants/meme'
import {
  downloadBlob,
  matchIsBlobShareable,
  shareBlob,
  shareBlobOrThrow
} from '~/lib/download'
import { keepaliveServerFnFetch } from '~/lib/server-fn-fetch'
import {
  getMemeExportFile,
  recordMemeExport
} from '~/server/meme/meme.functions'

export type ExportableMeme = Pick<MemeWithVideo, 'id' | 'title'>

type MemeExportParams = {
  meme: ExportableMeme
  mode: MemeExportMode
  format: MemeDerivedFormat
}

const fetchMemeExport = async ({ meme, mode, format }: MemeExportParams) => {
  const response = await getMemeExportFile({
    data: { memeId: meme.id, mode, format }
  })

  return response.blob()
}

type ExportMemeParams = MemeExportParams & {
  queryID?: string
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
  queryID,
  onFileRequested
}: ExportMemeParams) => {
  const filePromise = fetchMemeExport({ meme, mode, format })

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
    data: {
      memeId: meme.id,
      action: mode,
      conversion: { deliveredMode, format, queryID }
    },
    fetch: keepaliveServerFnFetch
  })

  return true
}
