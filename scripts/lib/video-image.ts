import { VideoSample } from 'mediabunny'
import sharp from 'sharp'

const RGBA_CHANNELS = 4
const LARGEST_SD_FRAME = { width: 704, height: 576 } as const

const SD_COLORS = {
  primaries: 'smpte170m',
  transfer: 'smpte170m',
  matrix: 'smpte170m',
  fullRange: false
} as const satisfies VideoColorSpaceInit

type ImageSize = {
  width: number
  height: number
}

const labelColorsLikeBrowsers = async (sample: VideoSample) => {
  const isUnlabelledSd =
    sample.colorSpace.matrix === null &&
    sample.codedWidth <= LARGEST_SD_FRAME.width &&
    sample.codedHeight <= LARGEST_SD_FRAME.height

  if (!isUnlabelledSd || sample.format === null) {
    return sample.clone()
  }

  const planes = new Uint8Array(sample.allocationSize())
  const layout = await sample.copyTo(planes)

  return new VideoSample(planes, {
    format: sample.format,
    codedWidth: sample.codedWidth,
    codedHeight: sample.codedHeight,
    layout,
    rotation: sample.rotation,
    timestamp: sample.timestamp,
    duration: sample.duration,
    colorSpace: SD_COLORS
  })
}

export const toImage = async (
  sample: VideoSample,
  { width, height }: ImageSize
) => {
  const labelled = await labelColorsLikeBrowsers(sample)
  const upright = await labelled.transform({ width, height, fit: 'fill' })
  labelled.close()

  try {
    const pixels = new Uint8Array(upright.allocationSize({ format: 'RGBA' }))
    await upright.copyTo(pixels, { format: 'RGBA' })
    const image = sharp(pixels, {
      raw: { width, height, channels: RGBA_CHANNELS }
    })

    return { image, colorSpace: upright.colorSpace }
  } finally {
    upright.close()
  }
}
