import React from 'react'
import { Settings } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '~/components/ui/tooltip'
import { AUTO_RENDITION, type RenditionChoice } from '~/constants/video'
import { chooseVideoRendition } from '~/lib/video-rendition'
import { m } from '~/paraglide/messages'

const KEYS_KEPT_FROM_PLAYER_HOTKEYS = {
  keysused: 'Enter ArrowUp ArrowDown'
}

const stopSpaceBeforePlayerHotkeys = (event: KeyboardEvent) => {
  if (event.key === ' ') {
    event.stopPropagation()
  }
}

const keepSpaceFromPlayerHotkeys = (button: HTMLButtonElement | null) => {
  button?.addEventListener('keydown', stopSpaceBeforePlayerHotkeys)

  return () => {
    button?.removeEventListener('keydown', stopSpaceBeforePlayerHotkeys)
  }
}

const formatResolution = (resolution: number) => {
  return `${resolution}p`
}

type MemeQualityPickerProps = {
  video: HTMLVideoElement
  resolutions: number[]
  chosen: RenditionChoice
  playingResolution: number | null
}

export const MemeQualityPicker = ({
  video,
  resolutions,
  chosen,
  playingResolution
}: MemeQualityPickerProps) => {
  const [isMenuOpen, setIsMenuOpen] = React.useState(false)

  const handleValueChange = (choice: RenditionChoice) => {
    chooseVideoRendition(video, choice)
  }

  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <button
                  ref={keepSpaceFromPlayerHotkeys}
                  type="button"
                  className="icon-button"
                  aria-label={m.meme_quality()}
                  {...KEYS_KEPT_FROM_PLAYER_HOTKEYS}
                />
              }
            />
          }
        >
          <Settings />
        </TooltipTrigger>
        {isMenuOpen ? null : (
          <TooltipContent side="top" sideOffset={8}>
            {m.meme_quality()}
          </TooltipContent>
        )}
      </Tooltip>
      <DropdownMenuContent
        side="top"
        align="end"
        sideOffset={8}
        className="dark"
      >
        <DropdownMenuRadioGroup
          value={chosen}
          onValueChange={handleValueChange}
          aria-label={m.meme_quality()}
        >
          <DropdownMenuRadioItem value={AUTO_RENDITION} closeOnClick>
            {m.meme_quality_auto()}
            {chosen === AUTO_RENDITION && playingResolution !== null ? (
              <span className="text-muted-foreground">
                {formatResolution(playingResolution)}
              </span>
            ) : null}
          </DropdownMenuRadioItem>
          {resolutions.map((resolution) => {
            return (
              <DropdownMenuRadioItem
                key={resolution}
                value={resolution}
                closeOnClick
              >
                {formatResolution(resolution)}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
