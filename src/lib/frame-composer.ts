import { VideoSample } from 'mediabunny'

const COLORS_APPLE_PLAYERS_SHOW_FAITHFULLY = {
  primaries: 'bt709',
  transfer: 'bt709',
  matrix: 'bt709',
  fullRange: false
} as const satisfies VideoColorSpaceInit

type CreateFrameComposerParams = {
  width: number
  height: number
}

export const createFrameComposer = ({
  width,
  height
}: CreateFrameComposerParams) => {
  const context = new OffscreenCanvas(width, height).getContext('2d', {
    willReadFrequently: true
  })

  if (context === null) {
    throw new Error('OffscreenCanvas 2D is unavailable')
  }

  const toVideoSample = (source: VideoSample) => {
    return new VideoSample(context.getImageData(0, 0, width, height).data, {
      format: 'RGBA',
      codedWidth: width,
      codedHeight: height,
      timestamp: source.timestamp,
      duration: source.duration,
      colorSpace: COLORS_APPLE_PLAYERS_SHOW_FAITHFULLY
    })
  }

  return { context, toVideoSample }
}
