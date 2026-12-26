import React from 'react'
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import {
  MediaActionTypes,
  useMediaDispatch,
  useMediaSelector
} from 'media-chrome/react/media-store'
import { usePlayback } from '~/components/meme/use-playback'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '~/components/ui/tooltip'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'

type PlayerButtonProps = {
  label: string
  onClick: () => void
  children: React.ReactNode
  isPressed?: boolean
  className?: string
}

const PlayerButton = ({
  label,
  onClick,
  isPressed,
  className,
  children
}: PlayerButtonProps) => {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className={cn('icon-button', className)}
            aria-label={label}
            aria-pressed={isPressed}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export const FullscreenButton = () => {
  const dispatch = useMediaDispatch()
  const isFullscreen =
    useMediaSelector((state) => {
      return state.mediaIsFullscreen
    }) ?? false

  const handleToggleFullscreen = () => {
    dispatch({
      type: isFullscreen
        ? MediaActionTypes.MEDIA_EXIT_FULLSCREEN_REQUEST
        : MediaActionTypes.MEDIA_ENTER_FULLSCREEN_REQUEST
    })
  }

  return (
    <PlayerButton
      label={isFullscreen ? m.meme_exit_fullscreen() : m.meme_fullscreen()}
      onClick={handleToggleFullscreen}
    >
      {isFullscreen ? <Minimize /> : <Maximize />}
    </PlayerButton>
  )
}

type PlayButtonProps = {
  className?: string
}

export const PlayButton = ({ className }: PlayButtonProps) => {
  const { isPaused, togglePlay } = usePlayback()

  return (
    <PlayerButton
      label={isPaused ? m.meme_play_video() : m.meme_pause_video()}
      className={className}
      onClick={togglePlay}
    >
      {isPaused ? (
        <Play className="fill-current" />
      ) : (
        <Pause className="fill-current" />
      )}
    </PlayerButton>
  )
}

export const MuteButton = () => {
  const dispatch = useMediaDispatch()
  const isMuted =
    useMediaSelector((state) => {
      return state.mediaMuted
    }) ?? false

  const handleToggleMute = () => {
    dispatch({
      type: isMuted
        ? MediaActionTypes.MEDIA_UNMUTE_REQUEST
        : MediaActionTypes.MEDIA_MUTE_REQUEST
    })
  }

  return (
    <PlayerButton
      label={isMuted ? m.meme_unmute() : m.meme_mute()}
      isPressed={isMuted}
      onClick={handleToggleMute}
    >
      {isMuted ? <VolumeX /> : <Volume2 />}
    </PlayerButton>
  )
}

export const CenterPlayButton = () => {
  const { isPaused, togglePlay } = usePlayback()

  return (
    <button
      type="button"
      className="meme-player-center"
      aria-label={isPaused ? m.meme_play_video() : m.meme_pause_video()}
      onClick={togglePlay}
    >
      {isPaused ? (
        <Play aria-hidden="true" className="meme-player-center-play" />
      ) : (
        <Pause aria-hidden="true" />
      )}
    </button>
  )
}
