import { Mp4OutputFormat, Quality } from 'mediabunny'
import { MEME_STORED_FILE_CONTENT_TYPES } from '~/constants/bunny'
import { WATERMARK_OPACITY, WATERMARK_WIDTH_RATIO } from '~/constants/watermark'
import { getWatermarkMargin } from '~/helpers/watermark'
import {
  convert,
  createBufferOutput,
  getVideoTrack,
  readOutput,
  readVideo
} from '~/lib/conversion'
import { createFrameComposer } from '~/lib/frame-composer'

type ApplyWatermarkParams = {
  video: Blob
  watermark: Blob
  onProgress: (progress: number) => void
}

export const applyWatermark = ({
  video,
  watermark,
  onProgress
}: ApplyWatermarkParams) => {
  return readVideo(video, async (input) => {
    const { width, height } = await getVideoTrack(input)
    const minSide = Math.min(width, height)
    const margin = getWatermarkMargin(minSide)
    const mark = await createImageBitmap(watermark, {
      resizeWidth: Math.round(minSide * WATERMARK_WIDTH_RATIO),
      resizeQuality: 'high'
    })
    const { context, toVideoSample } = createFrameComposer({ width, height })
    const output = createBufferOutput(
      new Mp4OutputFormat({ fastStart: 'in-memory' })
    )

    await convert({
      input,
      output,
      video: {
        codec: 'avc',
        quality: new Quality('high'),
        allowTransformationMetadata: false,
        processedWidth: width,
        processedHeight: height,
        process: (sample) => {
          context.globalAlpha = 1
          sample.draw(context, 0, 0, width, height)
          context.globalAlpha = WATERMARK_OPACITY
          context.drawImage(
            mark,
            width - mark.width - margin,
            height - mark.height - margin
          )

          return toVideoSample(sample)
        }
      },
      onProgress
    })

    return readOutput(output, MEME_STORED_FILE_CONTENT_TYPES.mp4)
  })
}
