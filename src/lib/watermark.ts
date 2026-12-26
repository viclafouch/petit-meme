import { Mp4OutputFormat, Quality, type VideoSample } from 'mediabunny'
import { MEME_STORED_FILE_CONTENT_TYPES } from '~/constants/bunny'
import { getWatermarkBox } from '~/helpers/watermark'
import {
  convert,
  createBufferOutput,
  getVideoTrack,
  readOutput,
  readVideo
} from '~/lib/conversion'
import { createFrameComposer } from '~/lib/frame-composer'

type StampParams = {
  width: number
  height: number
  box: ReturnType<typeof getWatermarkBox>
}

type StampFrame = (
  sample: VideoSample
) => VideoSample | OffscreenCanvas | Promise<VideoSample>

type StampVideoParams = {
  video: Blob
  prepareStamp: (params: StampParams) => Promise<StampFrame>
  onProgress?: (progress: number) => void
}

export const stampVideo = ({
  video,
  prepareStamp,
  onProgress
}: StampVideoParams) => {
  return readVideo(video, async (input) => {
    const { width, height } = await getVideoTrack(input)
    const box = getWatermarkBox({ width, height })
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
        process: await prepareStamp({ width, height, box })
      },
      onProgress
    })

    return readOutput(output, MEME_STORED_FILE_CONTENT_TYPES.mp4)
  })
}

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
  return stampVideo({
    video,
    onProgress,
    prepareStamp: async ({ width, height, box }) => {
      const mark = await createImageBitmap(watermark, {
        resizeWidth: box.width,
        resizeHeight: box.height,
        resizeQuality: 'high'
      })
      const { context, toFrame } = createFrameComposer({ width, height })

      return (sample) => {
        sample.draw(context, 0, 0, width, height)
        context.drawImage(mark, box.left, box.top)

        return toFrame(sample)
      }
    }
  })
}
