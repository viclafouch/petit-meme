import React from 'react'
import { LoaderCircle, Play } from 'lucide-react'
import {
  MediaActionTypes,
  useMediaDispatch,
  useMediaSelector
} from 'media-chrome/react/media-store'
import { useSpinDelay } from 'spin-delay'
import { ClientOnly } from '@tanstack/react-router'
import {
  CenterPlayButton,
  FullscreenButton,
  MuteButton,
  PlayButton
} from '~/components/meme/meme-player-buttons'
import { Scrubber, TimeDisplay } from '~/components/meme/meme-player-timeline'
import { MemeQualityMenu } from '~/components/meme/meme-quality-menu'
import { useControlsVisibility } from '~/components/meme/use-controls-visibility'
import { usePlayback } from '~/components/meme/use-playback'
import { VideoPlaybackError } from '~/components/meme/video-playback-error'
import { VideoPlayer } from '~/components/ui/kibo-ui/video-player'
import { useTouchTap } from '~/hooks/use-touch-tap'
import { buildVideoFirstFrameUrl } from '~/lib/bunny-public-urls'
import { cn } from '~/lib/utils'
import { afterPresentedFrame } from '~/lib/video-frame'
import { m } from '~/paraglide/messages'
import memePlayerCss from './meme-player.css?url'

const LOADING_SPINNER_DELAY = { delay: 700, minDuration: 300, ssr: false }

type PlaybackFailure = {
  handleRetry: () => void
}

const playOrReportBlocked = async (
  video: HTMLVideoElement,
  onBlocked: () => void
) => {
  try {
    await video.play()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      onBlocked()
    }
  }
}

type VideoPreload = React.ComponentProps<'video'>['preload']

type MemeVideoElementProps = {
  title: string
  autoPlay: boolean
  muted: boolean
  preload: VideoPreload
  onVideoChange: (video: HTMLVideoElement | null) => void
  onLoadStart: () => void
  onStart: () => void
  onAutoplayBlocked: () => void
}

const MemeVideoElement = ({
  title,
  autoPlay,
  muted,
  preload,
  onVideoChange,
  onLoadStart,
  onStart,
  onAutoplayBlocked
}: MemeVideoElementProps) => {
  const dispatch = useMediaDispatch()
  const videoRef = React.useCallback(
    (video: HTMLVideoElement | null) => {
      onVideoChange(video)
      dispatch({
        type: MediaActionTypes.MEDIA_ELEMENT_CHANGE_REQUEST,
        detail: video
      })
    },
    [dispatch, onVideoChange]
  )

  const handlePlaying = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    afterPresentedFrame(event.currentTarget, onStart)
  }

  const handleLoadedMetadata = (
    event: React.SyntheticEvent<HTMLVideoElement>
  ) => {
    if (autoPlay) {
      void playOrReportBlocked(event.currentTarget, onAutoplayBlocked)
    }
  }

  return (
    // oxlint-disable-next-line jsx-a11y/media-has-caption -- a Meme carries no captions, so there is no track to offer
    <video
      slot="media"
      data-testid="meme-video"
      aria-label={title}
      ref={videoRef}
      tabIndex={-1}
      crossOrigin=""
      className="meme-player-video"
      playsInline
      disablePictureInPicture
      disableRemotePlayback
      preload={preload}
      autoPlay={autoPlay}
      muted={muted}
      loop
      onLoadStart={onLoadStart}
      onPlaying={handlePlaying}
      onLoadedMetadata={handleLoadedMetadata}
    />
  )
}

type PlayerControlsProps = {
  video: HTMLVideoElement | null
  player: HTMLElement | null
  hasFullscreen: boolean
}

const PlayerControls = ({
  video,
  player,
  hasFullscreen
}: PlayerControlsProps) => {
  const { isPaused } = usePlayback()
  const { controlsRef, isShown } = useControlsVisibility({
    video,
    player,
    isPaused
  })

  return (
    <div
      ref={controlsRef}
      className="meme-player-controls"
      data-shown={isShown || undefined}
    >
      <CenterPlayButton />
      <div className="meme-player-chrome">
        <Scrubber video={video} />
        <div className="meme-player-bar">
          <PlayButton className="meme-player-bar-play" />
          <MuteButton />
          <TimeDisplay />
          <span className="flex-1" />
          <MemeQualityMenu video={video} />
          {hasFullscreen ? <FullscreenButton /> : null}
        </div>
      </div>
    </div>
  )
}

type TapToPlayProps = {
  video: HTMLVideoElement | null
  player: HTMLElement | null
  isAwaitingAutoplay: boolean
}

const TapToPlay = ({ video, player, isAwaitingAutoplay }: TapToPlayProps) => {
  const { isPaused, togglePlay } = usePlayback()

  useTouchTap({ surface: player, target: video, onTap: togglePlay })

  if (!isPaused || isAwaitingAutoplay) {
    return null
  }

  return (
    <span aria-hidden="true" className="meme-player-paused">
      <Play />
    </span>
  )
}

type MemePlayerTransportProps = {
  video: HTMLVideoElement | null
  className?: string
}

export const MemePlayerTransport = ({
  video,
  className
}: MemePlayerTransportProps) => {
  return (
    <div className={cn('meme-player-transport dark', className)}>
      <ClientOnly>
        <PlayButton />
        <MuteButton />
        <div className="meme-player-transport-scrubber">
          <Scrubber video={video} />
        </div>
        <TimeDisplay />
      </ClientOnly>
    </div>
  )
}

type LoadingIndicatorProps = {
  isAwaitingAutoplay: boolean
}

const LoadingIndicator = ({ isAwaitingAutoplay }: LoadingIndicatorProps) => {
  const isBuffering = useMediaSelector((state) => {
    return state.mediaPaused === false && state.mediaLoading === true
  })
  const isSpinnerVisible = useSpinDelay(
    isAwaitingAutoplay || isBuffering,
    LOADING_SPINNER_DELAY
  )

  if (!isSpinnerVisible) {
    return null
  }

  return (
    <output className="meme-player-loading">
      <LoaderCircle aria-hidden="true" />
      <span className="sr-only">{m.common_loading()}</span>
    </output>
  )
}

type MemePlayerProps = {
  bunnyId: string
  title: string
  onVideoChange: (video: HTMLVideoElement | null) => void
  poster?: string
  playbackFailure?: PlaybackFailure | null
  autoPlay?: boolean
  muted?: boolean
  preload?: VideoPreload
  hasFullscreen?: boolean
  hasControls?: boolean
  className?: string
  children?: React.ReactNode
}

export const MemePlayer = ({
  bunnyId,
  title,
  poster = buildVideoFirstFrameUrl(bunnyId),
  onVideoChange,
  playbackFailure = null,
  autoPlay = false,
  muted = false,
  preload = 'auto',
  hasFullscreen = true,
  hasControls = true,
  className,
  children
}: MemePlayerProps) => {
  const [video, setVideo] = React.useState<HTMLVideoElement | null>(null)
  const [player, setPlayer] = React.useState<HTMLElement | null>(null)
  const [startedBunnyId, setStartedBunnyId] = React.useState<string | null>(
    null
  )
  const [blockedBunnyId, setBlockedBunnyId] = React.useState<string | null>(
    null
  )
  const [loadStartedBunnyId, setLoadStartedBunnyId] = React.useState<
    string | null
  >(null)
  const hasStarted = startedBunnyId === bunnyId
  const hasLoadStarted = loadStartedBunnyId === bunnyId
  const isAwaitingAutoplay =
    autoPlay && !hasStarted && blockedBunnyId !== bunnyId

  const handleVideoChange = React.useCallback(
    (nextVideo: HTMLVideoElement | null) => {
      setVideo(nextVideo)
      setPlayer(nextVideo?.closest<HTMLElement>('media-controller') ?? null)
      onVideoChange(nextVideo)
    },
    [onVideoChange]
  )

  return (
    <VideoPlayer
      data-testid="meme-video-player"
      data-started={hasStarted || undefined}
      data-awaiting-autoplay={isAwaitingAutoplay || undefined}
      hotkeys={hasFullscreen ? undefined : 'nof'}
      className={cn('meme-player dark', className)}
    >
      <link rel="stylesheet" href={memePlayerCss} precedence="default" />
      <MemeVideoElement
        title={title}
        autoPlay={autoPlay}
        muted={muted}
        preload={preload}
        onVideoChange={handleVideoChange}
        onLoadStart={() => {
          setLoadStartedBunnyId(bunnyId)
        }}
        onStart={() => {
          setStartedBunnyId(bunnyId)
        }}
        onAutoplayBlocked={() => {
          setBlockedBunnyId(bunnyId)
        }}
      />
      <img
        data-testid="meme-poster"
        src={poster}
        alt=""
        fetchPriority="high"
        decoding="async"
        className="meme-player-poster"
      />
      {children}
      <ClientOnly>
        <LoadingIndicator
          isAwaitingAutoplay={isAwaitingAutoplay && hasLoadStarted}
        />
        {hasControls ? (
          <PlayerControls
            video={video}
            player={player}
            hasFullscreen={hasFullscreen}
          />
        ) : (
          <TapToPlay
            video={video}
            player={player}
            isAwaitingAutoplay={isAwaitingAutoplay}
          />
        )}
      </ClientOnly>
      {playbackFailure ? (
        <VideoPlaybackError onRetry={playbackFailure.handleRetry} />
      ) : null}
    </VideoPlayer>
  )
}
