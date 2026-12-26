import {
  WATERMARK_ASSET_SIZE,
  WATERMARK_MARGIN_RATIO,
  WATERMARK_SIZE_RATIOS
} from '~/constants/watermark'

type FrameSize = {
  width: number
  height: number
}

export const getWatermarkBox = (frame: FrameSize) => {
  const shortSide = Math.min(frame.width, frame.height)
  const margin = Math.round(shortSide * WATERMARK_MARGIN_RATIO)
  const width = Math.round(
    Math.max(
      shortSide * WATERMARK_SIZE_RATIOS.shortSide,
      frame.width * WATERMARK_SIZE_RATIOS.frameWidth
    )
  )
  const height = Math.round(
    width * (WATERMARK_ASSET_SIZE.height / WATERMARK_ASSET_SIZE.width)
  )

  return {
    width,
    height,
    left: frame.width - width - margin,
    top: frame.height - height - margin
  }
}
