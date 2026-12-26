import { VideoSampleSink, type VideoSample } from 'mediabunny'
import { MEME_STORED_FILE_CONTENT_TYPES } from '~/constants/bunny'
import { PERCENT_SCALE } from '~/constants/number'
import { buildVideoImageUrl } from '~/lib/bunny-public-urls'
import { getVideoTrack, readVideo } from '~/lib/conversion'
import { createFrameComposer } from '~/lib/frame-composer'

const FIRST_FRAME_QUALITY = {
  best: 75,
  high: 60,
  medium: 45,
  low: 30
} as const

const FIRST_FRAME_QUALITIES = [
  FIRST_FRAME_QUALITY.best,
  FIRST_FRAME_QUALITY.high,
  FIRST_FRAME_QUALITY.medium,
  FIRST_FRAME_QUALITY.low
] as const

type FirstFrameQuality = (typeof FIRST_FRAME_QUALITIES)[number]

type EncodeFirstFrameWithinBudgetParams = {
  encode: (quality: FirstFrameQuality) => Promise<Uint8Array>
  maxBytes: number
}

export const encodeFirstFrameWithinBudget = async ({
  encode,
  maxBytes
}: EncodeFirstFrameWithinBudgetParams) => {
  const encodeFrom = async (
    quality: FirstFrameQuality,
    lowerQualities: readonly FirstFrameQuality[]
  ): Promise<Uint8Array> => {
    const image = await encode(quality)
    const [nextQuality, ...remainingQualities] = lowerQualities

    if (image.byteLength <= maxBytes || nextQuality === undefined) {
      return image
    }

    return encodeFrom(nextQuality, remainingQualities)
  }

  const [bestQuality, ...lowerQualities] = FIRST_FRAME_QUALITIES

  return encodeFrom(bestQuality, lowerQualities)
}

export const fetchThumbnailBytes = async (bunnyId: string) => {
  const response = await fetch(buildVideoImageUrl(bunnyId), { method: 'HEAD' })
  const thumbnailBytes = Number(response.headers.get('Content-Length'))

  if (!response.ok || !thumbnailBytes) {
    throw new Error(
      `The thumbnail of ${bunnyId} answered ${response.status} without its weight`
    )
  }

  return thumbnailBytes
}

const encodeWebp = async (canvas: OffscreenCanvas, quality: number) => {
  const type = MEME_STORED_FILE_CONTENT_TYPES['first-frame']
  const image = await canvas.convertToBlob({
    type,
    quality: quality / PERCENT_SCALE
  })

  if (image.type !== type) {
    throw new Error('Safari ne crée pas d’image WebP : passe par Chrome')
  }

  return new Uint8Array(await image.arrayBuffer())
}

type ReadFirstFrameParams = {
  sample: VideoSample
  width: number
  height: number
}

export const readFirstFrame = <TResult>(
  video: Blob,
  read: (frame: ReadFirstFrameParams) => Promise<TResult>
) => {
  return readVideo(video, async (input) => {
    const { videoTrack, width, height } = await getVideoTrack(input)
    const firstShownTimestamp = Math.max(
      0,
      await videoTrack.getFirstTimestamp()
    )
    const sample = await new VideoSampleSink(videoTrack).getSample(
      firstShownTimestamp
    )

    if (sample === null) {
      throw new Error('The video has no first frame')
    }

    try {
      return await read({ sample, width, height })
    } finally {
      sample.close()
    }
  })
}

type ExtractFirstFrameParams = {
  video: Blob
  maxBytes: number
}

export const extractFirstFrame = ({
  video,
  maxBytes
}: ExtractFirstFrameParams) => {
  return readFirstFrame(video, async ({ sample, width, height }) => {
    const { context } = createFrameComposer({ width, height })

    sample.draw(context, 0, 0, width, height)

    const image = await encodeFirstFrameWithinBudget({
      encode: (quality) => {
        return encodeWebp(context.canvas, quality)
      },
      maxBytes
    })

    return new Blob([new Uint8Array(image)], {
      type: MEME_STORED_FILE_CONTENT_TYPES['first-frame']
    })
  })
}
