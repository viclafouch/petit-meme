import React from 'react'
import { Crown } from 'lucide-react'
import {
  MEME_ACTION_ICON_CLASS_NAMES,
  MEME_EXPORT_CHOICE_LABELS,
  MEME_EXPORT_MODE_DISPLAY,
  MEME_FORMAT_DISPLAY,
  type MemeExportChoice
} from '~/components/meme/meme-sheet'
import { useIsPremium } from '~/components/premium/use-is-premium'
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '~/components/ui/dropdown-menu'
import type { MemeDerivedFormat } from '~/constants/bunny'
import type { MemeExportMode } from '~/constants/meme'
import { FREE_CAPS } from '~/helpers/cap'
import { m } from '~/paraglide/messages'
import { dialogIntent } from '~/stores/dialog.store'

type ChoiceItemProps = {
  choice: MemeExportChoice
  onSelect: () => void
  isLocked?: boolean
  descriptionId?: string
}

const LOCKED_CHOICE_DIALOGS = {
  watermarked: null,
  original: 'watermark-upsell',
  sound: 'audio-upsell'
} as const satisfies Record<MemeExportChoice, string | null>

const ChoiceItem = ({
  choice,
  onSelect,
  isLocked = false,
  descriptionId
}: ChoiceItemProps) => {
  const { icon: ChoiceIcon, iconClassName } =
    MEME_FORMAT_DISPLAY[choice === 'sound' ? 'mp3' : 'mp4']
  const { title, detail } = MEME_EXPORT_CHOICE_LABELS[choice]

  return (
    <DropdownMenuItem
      onClick={onSelect}
      aria-describedby={descriptionId}
      {...dialogIntent(isLocked ? LOCKED_CHOICE_DIALOGS[choice] : null)}
    >
      <ChoiceIcon className={iconClassName} />
      {title()} {detail()}
      {isLocked ? (
        <span className="ml-auto pl-6">
          <Crown
            aria-hidden="true"
            className="size-3.5 fill-current text-amber-600! dark:text-amber-400!"
          />
          <span className="sr-only"> {m.premium_badge()}</span>
        </span>
      ) : null}
    </DropdownMenuItem>
  )
}

type MemeExportSubmenuProps = {
  mode: MemeExportMode
  onExport: (format: MemeDerivedFormat) => void
  onRemoveWatermark: () => void
}

export const MemeExportSubmenu = ({
  mode,
  onExport,
  onRemoveWatermark
}: MemeExportSubmenuProps) => {
  const isPremium = useIsPremium()
  const limitId = React.useId()
  const { icon: ModeIcon, label } = MEME_EXPORT_MODE_DISPLAY[mode]

  const exportVideo = () => {
    onExport('mp4')
  }

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <ModeIcon className={MEME_ACTION_ICON_CLASS_NAMES[mode]} />
        {label()}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {isPremium ? null : (
          <ChoiceItem
            choice="watermarked"
            onSelect={exportVideo}
            descriptionId={limitId}
          />
        )}
        <ChoiceItem
          choice="original"
          isLocked={!isPremium}
          onSelect={isPremium ? exportVideo : onRemoveWatermark}
        />
        <ChoiceItem
          choice="sound"
          isLocked={!isPremium}
          onSelect={() => {
            onExport('mp3')
          }}
        />
        {isPremium ? null : (
          <p
            id={limitId}
            className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground"
          >
            {m.meme_export_free_note({ cap: FREE_CAPS.export })}
          </p>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
