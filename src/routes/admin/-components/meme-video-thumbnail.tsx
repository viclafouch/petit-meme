import { Badge } from '~/components/ui/badge'
import { formatClockDuration } from '~/helpers/duration'
import {
  toThumbnailLoadingProps,
  type ThumbnailPriority
} from '~/helpers/thumbnail'
import {
  buildVideoImageUrl,
  buildVideoPreviewUrl
} from '~/lib/bunny-public-urls'
import { getLocale } from '~/paraglide/runtime'

type MemeVideoThumbnailProps = {
  bunnyId: string
  duration: number
  children: React.ReactNode
  priority?: ThumbnailPriority
}

export const MemeVideoThumbnail = ({
  bunnyId,
  duration,
  priority = 'lazy',
  children
}: MemeVideoThumbnailProps) => {
  return (
    <div className="relative isolate size-full">
      <img
        src={buildVideoImageUrl(bunnyId)}
        alt=""
        {...toThumbnailLoadingProps(priority)}
        decoding="async"
        className="absolute inset-0 size-full object-cover"
      />
      <img
        src={buildVideoPreviewUrl(bunnyId)}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 z-10 hidden size-full object-cover opacity-0 transition-[opacity,display] transition-discrete duration-600 group-focus-within:block group-focus-within:opacity-100 group-hover:block group-hover:opacity-100 group-focus-within:starting:opacity-0 group-hover:starting:opacity-0"
      />
      <div className="absolute bottom-1 left-1 z-30">
        <Badge size="sm" variant="black">
          {formatClockDuration(duration, getLocale())}
        </Badge>
      </div>
      <div className="absolute inset-0 z-40">{children}</div>
    </div>
  )
}
