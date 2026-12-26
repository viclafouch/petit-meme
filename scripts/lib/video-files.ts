import path from 'node:path'
import { VideoSample } from 'mediabunny'
import sharp from 'sharp'
import { registerMediabunnyServer } from '@mediabunny/server'
import { WATERMARK_ASSET_PATH } from '~/constants/watermark'
import { encodeFirstFrameWithinBudget, readFirstFrame } from '~/lib/first-frame'
import { BT709_COLORS } from '~/lib/frame-composer'
import { stampVideo } from '~/lib/watermark'
import { toImage } from './video-image'

const WATERMARK_PATH = path.resolve(`public${WATERMARK_ASSET_PATH}`)

registerMediabunnyServer()

export const watermarkVideo = (video: Blob) => {
  return stampVideo({
    video,
    prepareStamp: async ({ width, height, box }) => {
      const mark = await sharp(WATERMARK_PATH)
        .resize({ width: box.width, height: box.height, fit: 'fill' })
        .toBuffer()

      return async (sample) => {
        const { image, colorSpace } = await toImage(sample, { width, height })
        const stamped = await image
          .composite([{ input: mark, left: box.left, top: box.top }])
          .raw()
          .toBuffer()

        return new VideoSample(stamped, {
          format: 'RGBA',
          codedWidth: width,
          codedHeight: height,
          timestamp: sample.timestamp,
          duration: sample.duration,
          colorSpace: {
            ...BT709_COLORS,
            primaries: colorSpace.primaries ?? BT709_COLORS.primaries,
            transfer: colorSpace.transfer ?? BT709_COLORS.transfer
          }
        })
      }
    }
  })
}

type EncodeFirstFrameParams = {
  video: Blob
  maxBytes: number
}

export const encodeFirstFrame = ({
  video,
  maxBytes
}: EncodeFirstFrameParams) => {
  return readFirstFrame(video, async ({ sample, width, height }) => {
    const { image } = await toImage(sample, { width, height })

    return encodeFirstFrameWithinBudget({
      encode: (quality) => {
        return image.clone().webp({ quality }).toBuffer()
      },
      maxBytes
    })
  })
}
