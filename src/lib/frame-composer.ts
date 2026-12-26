import { VideoSample } from 'mediabunny'

export const BT709_COLORS = {
  primaries: 'bt709',
  transfer: 'bt709',
  matrix: 'bt709',
  fullRange: false
} as const satisfies VideoColorSpaceInit

const GREY_PROBE = {
  size: 2,
  i420Bytes: 6,
  i420Level: 128,
  untouchedRed: 130,
  tolerance: 4
} as const

type CreateFrameComposerParams = {
  width: number
  height: number
}

const createContext = (
  { width, height }: CreateFrameComposerParams,
  settings?: CanvasRenderingContext2DSettings
) => {
  const context = new OffscreenCanvas(width, height).getContext('2d', settings)

  if (context === null) {
    throw new Error('OffscreenCanvas 2D is unavailable')
  }

  return context
}

const matchCanvasKeepsVideoColors = () => {
  const { size, i420Bytes, i420Level, untouchedRed, tolerance } = GREY_PROBE
  const context = createContext({ width: size, height: size })
  const grey = new VideoSample(new Uint8Array(i420Bytes).fill(i420Level), {
    format: 'I420',
    codedWidth: size,
    codedHeight: size,
    timestamp: 0,
    colorSpace: BT709_COLORS
  })

  grey.draw(context, 0, 0)
  grey.close()

  const [red = 0] = context.getImageData(0, 0, 1, 1).data

  return Math.abs(red - untouchedRed) <= tolerance
}

export const createFrameComposer = ({
  width,
  height
}: CreateFrameComposerParams) => {
  const isCanvasMislabelled = matchCanvasKeepsVideoColors()
  const context = createContext(
    { width, height },
    { willReadFrequently: isCanvasMislabelled }
  )

  const toFrame = (source: VideoSample) => {
    if (!isCanvasMislabelled) {
      return context.canvas
    }

    return new VideoSample(context.getImageData(0, 0, width, height).data, {
      format: 'RGBA',
      codedWidth: width,
      codedHeight: height,
      timestamp: source.timestamp,
      duration: source.duration,
      colorSpace: BT709_COLORS
    })
  }

  return { context, toFrame }
}
