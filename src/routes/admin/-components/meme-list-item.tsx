import React from 'react'
import { Bookmark, Eye, type LucideIcon, Tag } from 'lucide-react'
import * as motion from 'motion/react-m'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Badge } from '~/components/ui/badge'
import { Skeleton } from '~/components/ui/skeleton'
import { DEFAULT_MEME_TITLE, MemeStatusMeta } from '~/constants/meme'
import { formatCount } from '~/helpers/number'
import { cn } from '~/lib/utils'
import { matchIsVideoPlayable, resolveLatestBunnyStatus } from '~/lib/video'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'
import { getAdminVideoStatusQueryOpts } from '~/queries/admin/meme'
import { MemeVideoThumbnail } from '~/routes/admin/-components/meme-video-thumbnail'
import type { AdminMemeRecord } from '~/server/admin/meme/meme.functions'

const VIDEO_STATUS_POLL_INTERVAL_MS = 30_000

type MemeStatProps = {
  icon: LucideIcon
  label: string
  value: number
}

const MemeStat = ({ icon: Icon, label, value }: MemeStatProps) => {
  return (
    <span
      className="flex items-center gap-1 text-xs tabular-nums"
      title={label}
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden className="flex items-center gap-1">
        <Icon className="size-3.5" />
        {value}
      </span>
    </span>
  )
}

type MemeListItemProps = {
  meme: AdminMemeRecord
}

export const MemeListItem = React.memo(({ meme }: MemeListItemProps) => {
  const isInitiallyPlayable = matchIsVideoPlayable(meme.video.bunnyStatus)

  const videoStatusQuery = useQuery({
    ...getAdminVideoStatusQueryOpts(meme.video.id),
    enabled: !isInitiallyPlayable,
    refetchInterval: ({ state }) => {
      if (state.data !== undefined && matchIsVideoPlayable(state.data.status)) {
        return false
      }

      return VIDEO_STATUS_POLL_INTERVAL_MS
    }
  })

  const currentStatus = resolveLatestBunnyStatus(
    videoStatusQuery.data?.status,
    meme.video.bunnyStatus
  )
  const isPlayable = matchIsVideoPlayable(currentStatus)
  const statusMeta = MemeStatusMeta[meme.status]
  const hasPlaceholderTitle = meme.title === DEFAULT_MEME_TITLE
  const categoryLabel =
    meme.categoryCount === 0
      ? m.meme_categories_none()
      : m.meme_categories({ count: meme.categoryCount })

  return (
    <motion.div className="group relative flex w-full flex-col gap-2 text-sm sm:min-w-0">
      <motion.div className="group bg-muted relative aspect-video w-full overflow-hidden rounded-lg border border-white/10 text-sm">
        {isPlayable ? (
          <motion.div
            initial={{ opacity: isInitiallyPlayable ? 1 : 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 2 }}
            className="relative size-full"
          >
            <MemeVideoThumbnail
              bunnyId={meme.video.bunnyId}
              duration={meme.video.duration}
            >
              <Link
                to="/admin/library/$memeId"
                className="size-full cursor-pointer place-items-center text-white/80 transition-all delay-75 md:opacity-0 grid group-hover:opacity-100 group-focus-within:opacity-100"
                params={{ memeId: meme.id }}
                aria-label={`Voir ${meme.title}`}
              />
            </MemeVideoThumbnail>
          </motion.div>
        ) : (
          <div className="relative flex size-full items-center justify-center">
            <Skeleton className="absolute inset-0 size-full bg-muted" />
            <div className="absolute">
              <Badge variant="outline">Processing...</Badge>
            </div>
          </div>
        )}
        <div className="absolute top-1.5 right-1.5 z-30">
          <Badge variant={statusMeta.badgeVariant} size="sm">
            {statusMeta.label}
          </Badge>
        </div>
      </motion.div>
      <div className="flex w-full items-start justify-between gap-3">
        <div className="flex w-full flex-col gap-1.5">
          <Link
            to="/admin/library/$memeId"
            params={{ memeId: meme.id }}
            title={meme.title}
            className={cn(
              'line-clamp-1 font-medium leading-none text-foreground',
              hasPlaceholderTitle && 'text-destructive-foreground'
            )}
          >
            {meme.title}
          </Link>
          <div className="flex items-center gap-3 text-muted-foreground">
            <MemeStat
              icon={Eye}
              label={m.meme_views({
                count: meme.viewCount,
                formattedCount: formatCount(
                  meme.viewCount,
                  getLocale(),
                  'standard'
                )
              })}
              value={meme.viewCount}
            />
            <MemeStat
              icon={Tag}
              label={categoryLabel}
              value={meme.categoryCount}
            />
            <MemeStat
              icon={Bookmark}
              label={m.meme_bookmarks({ count: meme.bookmarkCount })}
              value={meme.bookmarkCount}
            />
          </div>
        </div>
      </div>
    </motion.div>
  )
})

MemeListItem.displayName = 'MemeListItem'
