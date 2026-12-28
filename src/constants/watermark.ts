export const WATERMARK_ASSET_PATH = '/images/watermark.png'

export const SMALL_WATERMARK_PATH = '/images/watermark-small.webp'

export const WATERMARK_ASSET_SIZE = { width: 1200, height: 290 } as const

export const WATERMARK_SIZE_RATIOS = {
  shortSide: 0.4,
  frameWidth: 0.27
} as const

export const WATERMARK_MARGIN_RATIO = 0.018

const WATERMARK_VERSION = 2

export const buildWatermarkedFileName = (bunnyId: string) => {
  return `${bunnyId}.v${WATERMARK_VERSION}.mp4`
}

export const WATERMARKED_SOURCE_KEY = `watermark-${WATERMARK_VERSION}`
