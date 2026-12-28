import type { MemeWithVideo } from '~/constants/meme'
import { PERCENT_SCALE } from '~/constants/number'
import { SMALL_WATERMARK_PATH } from '~/constants/watermark'
import { getWatermarkBox } from '~/helpers/watermark'
import {
  buildVideoImageUrl,
  buildVideoPreviewUrl
} from '~/lib/bunny-public-urls'
import { cn } from '~/lib/utils'

const FALLBACK_FRAME_SIZE = { width: 1280, height: 720 } as const

const toPercent = (length: number, total: number) => {
  return `${(length / total) * PERCENT_SCALE}%`
}

type WatermarkFrameProps = {
  video: MemeWithVideo['video']
  isWatermarked: boolean
  isAnimated?: boolean
  className?: string
}

export const WatermarkFrame = ({
  video,
  isWatermarked,
  isAnimated = false,
  className
}: WatermarkFrameProps) => {
  const width = video.width ?? FALLBACK_FRAME_SIZE.width
  const height = video.height ?? FALLBACK_FRAME_SIZE.height
  const box = getWatermarkBox({ width, height })
  const ratio = width / height

  return (
    <div
      aria-hidden="true"
      className={cn(
        '@container-size relative overflow-hidden bg-black',
        className
      )}
    >
      <div
        className="absolute right-0 bottom-0"
        style={{ width: `max(100cqw, 100cqh * ${ratio})`, aspectRatio: ratio }}
      >
        <img
          src={buildVideoImageUrl(video.bunnyId)}
          alt=""
          decoding="async"
          className="size-full object-cover"
        />
        {isAnimated && width >= height ? (
          <img
            src={buildVideoPreviewUrl(video.bunnyId)}
            data-testid="animated-preview"
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 hidden size-full object-cover motion-safe:mouse:block"
          />
        ) : null}
        <img
          src={SMALL_WATERMARK_PATH}
          alt=""
          decoding="async"
          data-watermarked={isWatermarked}
          className="absolute origin-bottom-right transition-[opacity,scale] duration-(--duration-base) ease-out-strong data-[watermarked=false]:scale-50 data-[watermarked=false]:opacity-0 motion-reduce:transition-none"
          style={{
            width: toPercent(box.width, width),
            left: toPercent(box.left, width),
            top: toPercent(box.top, height)
          }}
        />
      </div>
    </div>
  )
}
