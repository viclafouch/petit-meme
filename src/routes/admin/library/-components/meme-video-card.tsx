import React from 'react'
import { Clock, LoaderCircle, Play, TriangleAlert } from 'lucide-react'
import { MemePlayer } from '~/components/meme/meme-player'
import { useMemeHls } from '~/components/meme/use-meme-hls'
import { Card } from '~/components/ui/card'
import type { MemeFullData } from '~/constants/meme'
import { buildVideoImageUrl } from '~/lib/bunny-public-urls'
import { cn } from '~/lib/utils'
import { resolveEncodingStepLabel } from '~/routes/admin/library/-lib/meme-video'
import type { MemeVideoStatus } from './use-meme-video-status'

const STAGE_CLASS_NAME = 'relative block aspect-video w-full bg-black'

type BunnyThumbnailProps = {
  bunnyId: string
}

const BunnyThumbnail = ({ bunnyId }: BunnyThumbnailProps) => {
  const [hasFailed, setHasFailed] = React.useState(false)

  const detectErrorBeforeHydration = (image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) {
      setHasFailed(true)
    }
  }

  if (hasFailed) {
    return null
  }

  return (
    <img
      ref={detectErrorBeforeHydration}
      src={buildVideoImageUrl(bunnyId)}
      alt=""
      decoding="async"
      className="absolute inset-0 size-full object-contain opacity-50"
      onError={() => {
        setHasFailed(true)
      }}
    />
  )
}

type EncodingStageProps = {
  bunnyId: string
  bunnyStatus: number
  isPlayQueued: boolean
  onTogglePlayQueued: () => void
}

const EncodingStage = ({
  bunnyId,
  bunnyStatus,
  isPlayQueued,
  onTogglePlayQueued
}: EncodingStageProps) => {
  return (
    <div className={STAGE_CLASS_NAME}>
      <BunnyThumbnail key={bunnyStatus} bunnyId={bunnyId} />
      <button
        type="button"
        aria-pressed={isPlayQueued}
        aria-label="Lancer la vidéo dès qu’elle est prête"
        className="absolute inset-0 grid place-items-center text-white outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        onClick={onTogglePlayQueued}
      >
        <span className="grid size-14 place-items-center rounded-full bg-black/60">
          {isPlayQueued ? (
            <Clock aria-hidden className="size-6" />
          ) : (
            <Play aria-hidden className="size-6 fill-current" />
          )}
        </span>
      </button>
      <output className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-t from-black/90 to-transparent p-4 pt-10 text-white">
        <span className="flex items-center gap-2 text-sm font-medium">
          <LoaderCircle
            aria-hidden
            className="size-4 motion-safe:animate-spin"
          />
          {resolveEncodingStepLabel(bunnyStatus)}
        </span>
        <span className="text-xs text-white/70">
          {isPlayQueued
            ? 'La vidéo démarrera dès qu’elle sera prête.'
            : 'Elle se lance ici dès que Bunny a fini.'}
        </span>
      </output>
    </div>
  )
}

const VIDEO_ERROR_TITLES = {
  failed: 'L’encodage Bunny a échoué',
  deleted: 'La vidéo n’existe plus chez Bunny'
} as const

type VideoErrorStageProps = {
  phase: keyof typeof VIDEO_ERROR_TITLES
}

const VideoErrorStage = ({ phase }: VideoErrorStageProps) => {
  return (
    <div
      role="alert"
      className={cn(
        STAGE_CLASS_NAME,
        'flex flex-col items-center justify-center gap-2 p-6 text-center text-white'
      )}
    >
      <TriangleAlert aria-hidden className="size-6" />
      <p className="text-sm font-medium">{VIDEO_ERROR_TITLES[phase]}</p>
      <p className="text-xs text-white/70">
        Supprime ce Meme, puis importe la vidéo à nouveau.
      </p>
    </div>
  )
}

type ReadyStageProps = {
  meme: MemeFullData
  isPlayQueued: boolean
}

const ReadyStage = ({ meme, isPlayQueued }: ReadyStageProps) => {
  const { videoCallbackRef, playbackFailure } = useMemeHls({
    memeId: meme.id
  })

  return (
    <MemePlayer
      bunnyId={meme.video.bunnyId}
      title={meme.title}
      poster={buildVideoImageUrl(meme.video.bunnyId)}
      preload={isPlayQueued ? 'auto' : 'metadata'}
      autoPlay={isPlayQueued}
      muted
      onVideoChange={videoCallbackRef}
      playbackFailure={playbackFailure}
      className={STAGE_CLASS_NAME}
    />
  )
}

type MemeVideoCardProps = {
  meme: MemeFullData
  videoStatus: MemeVideoStatus
  className?: string
}

export const MemeVideoCard = ({
  meme,
  videoStatus,
  className
}: MemeVideoCardProps) => {
  const [isPlayQueued, setIsPlayQueued] = React.useState(false)
  const { phase, bunnyStatus } = videoStatus

  const renderStage = () => {
    if (phase === 'ready') {
      return <ReadyStage meme={meme} isPlayQueued={isPlayQueued} />
    }

    if (phase === 'encoding') {
      return (
        <EncodingStage
          bunnyId={meme.video.bunnyId}
          bunnyStatus={bunnyStatus}
          isPlayQueued={isPlayQueued}
          onTogglePlayQueued={() => {
            setIsPlayQueued((current) => {
              return !current
            })
          }}
        />
      )
    }

    return <VideoErrorStage phase={phase} />
  }

  return (
    <Card className={cn('overflow-hidden py-0', className)}>
      {renderStage()}
    </Card>
  )
}
