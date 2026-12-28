import { ExternalLink } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { Badge } from '~/components/ui/badge'
import { Checkbox } from '~/components/ui/checkbox'
import { Label } from '~/components/ui/label'
import { SECOND } from '~/constants/time'
import { formatClockDuration } from '~/helpers/duration'
import { getLocale } from '~/paraglide/runtime'
import type { TweetVideos } from '~/server/admin/import/import.functions'

const LINK_CLASS =
  'flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'

type TweetVideoTileProps = {
  video: TweetVideos['videos'][number]
  label: string
  originLabel: string | null
  isSelected: boolean
  isDisabled: boolean
  onSelectedChange: (isSelected: boolean) => void
}

export const TweetVideoTile = ({
  video,
  label,
  originLabel,
  isSelected,
  isDisabled,
  onSelectedChange
}: TweetVideoTileProps) => {
  return (
    <>
      <Label className="relative isolate block aspect-square cursor-pointer overflow-hidden rounded-lg border bg-muted transition-shadow has-data-checked:border-primary has-data-checked:ring-2 has-data-checked:ring-primary has-data-disabled:cursor-default has-data-disabled:opacity-60">
        <span className="sr-only">{label}</span>
        {video.posterUrl ? (
          <img
            src={video.posterUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover"
          />
        ) : null}
        <Checkbox
          checked={isSelected}
          onCheckedChange={onSelectedChange}
          disabled={isDisabled}
          className="absolute top-2 left-2 size-5 bg-background dark:bg-background"
        />
        <span className="absolute inset-x-1.5 bottom-1.5 flex flex-wrap items-center justify-between gap-1">
          <Badge size="sm" variant="black">
            {video.durationMs === null
              ? 'GIF, sans son'
              : formatClockDuration(video.durationMs / SECOND, getLocale())}
          </Badge>
          {originLabel === null ? null : (
            <Badge size="sm" variant="black">
              {originLabel}
            </Badge>
          )}
        </span>
      </Label>
      {video.memeId === null ? (
        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASS}
        >
          Voir sur X
          <ExternalLink aria-hidden className="size-3" />
          <span className="sr-only">{label}</span>
        </a>
      ) : (
        <Link
          to="/admin/library/$memeId"
          params={{ memeId: video.memeId }}
          target="_blank"
          className={LINK_CLASS}
        >
          Déjà importée
          <ExternalLink aria-hidden className="size-3" />
          <span className="sr-only">{label}</span>
        </Link>
      )}
    </>
  )
}
