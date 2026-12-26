import type { MemeStoredFile } from '~/constants/bunny'
import { createSteppedProgress } from '~/helpers/progress'
import { extractFirstFrame } from '~/lib/first-frame'
import { extractMp3 } from '~/lib/mp3'
import { applyWatermark } from '~/lib/watermark'
import type { PublishStep } from '~/routes/admin/library/-lib/publish-run'

export type MemeFiles = Record<MemeStoredFile, Blob>

export type MemeFilesRequest = {
  video: Blob
  watermark: Blob
  thumbnailBytes: number
}

export type MemeFilesResponse =
  | {
      type: 'step'
      step: Extract<
        PublishStep,
        'watermarking' | 'extracting-mp3' | 'extracting-first-frame'
      >
    }
  | { type: 'progress'; progress: number }
  | { type: 'built'; files: MemeFiles }
  | { type: 'failed'; message: string }

const reply = (response: MemeFilesResponse) => {
  globalThis.postMessage(response, { transfer: [] })
}

const buildFiles = async ({
  video,
  watermark,
  thumbnailBytes
}: MemeFilesRequest): Promise<MemeFiles> => {
  reply({ type: 'step', step: 'watermarking' })
  const mp4 = await applyWatermark({
    video,
    watermark,
    onProgress: createSteppedProgress((progress) => {
      reply({ type: 'progress', progress })
    })
  })

  reply({ type: 'step', step: 'extracting-mp3' })
  const mp3 = await extractMp3(video)

  reply({ type: 'step', step: 'extracting-first-frame' })
  const firstFrame = await extractFirstFrame({
    video,
    maxBytes: thumbnailBytes
  })

  return { mp4, mp3, 'first-frame': firstFrame }
}

const handleRequest = async (request: MemeFilesRequest) => {
  try {
    reply({ type: 'built', files: await buildFiles(request) })
  } catch (error) {
    reply({
      type: 'failed',
      message: error instanceof Error ? error.message : String(error)
    })
  }
}

globalThis.addEventListener(
  'message',
  (event: MessageEvent<MemeFilesRequest>) => {
    void handleRequest(event.data)
  }
)
