import React from 'react'
import { MemeFormatChip } from '~/components/meme/meme-format-chip'
import {
  MEME_EXPORT_MODE_DISPLAY,
  MEME_FORMAT_DISPLAY,
  MEME_FORMAT_EXPORT_LABELS
} from '~/components/meme/meme-sheet'
import { PremiumLockBadge } from '~/components/premium/premium-lock-badge'
import { useIsPremium } from '~/components/premium/use-is-premium'
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '~/components/ui/dropdown-menu'
import { MEME_DERIVED_FORMATS, type MemeDerivedFormat } from '~/constants/bunny'
import type { MemeExportMode } from '~/constants/meme'
import { matchIsFormatLocked } from '~/helpers/premium'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'
import { dialogIntent } from '~/stores/dialog.store'

const MENU_ITEM_CLASS_NAME = 'py-2.5 md:py-1.5'

type FormatContentProps = {
  format: MemeDerivedFormat
  label: string
  isLocked: boolean
}

const FormatContent = ({ format, label, isLocked }: FormatContentProps) => {
  const { icon: FormatIcon, iconClassName } = MEME_FORMAT_DISPLAY[format]

  return (
    <>
      <FormatIcon className={iconClassName} />
      {label}
      <span className="ml-auto flex items-center gap-1.5 pl-4">
        <MemeFormatChip format={format} />
        {isLocked ? <PremiumLockBadge /> : null}
      </span>
    </>
  )
}

type MemeExportMenuItemsProps = {
  mode: MemeExportMode
  onExport: (format: MemeDerivedFormat) => void
  onRemoveWatermark: () => void
}

const MemeExportMenuItems = ({
  mode,
  onExport,
  onRemoveWatermark
}: MemeExportMenuItemsProps) => {
  const isPremium = useIsPremium()

  return MEME_DERIVED_FORMATS.map((format) => {
    const isLocked = matchIsFormatLocked(format, isPremium)

    return (
      <React.Fragment key={format}>
        <DropdownMenuItem
          className={cn(
            MENU_ITEM_CLASS_NAME,
            isLocked ? 'text-muted-foreground' : null
          )}
          onClick={() => {
            onExport(format)
          }}
          {...dialogIntent(isLocked ? 'audio-upsell' : null)}
        >
          <FormatContent
            format={format}
            label={MEME_FORMAT_EXPORT_LABELS[mode][format]()}
            isLocked={isLocked}
          />
        </DropdownMenuItem>
        {format === 'mp4' && !isPremium ? (
          <DropdownMenuItem
            className={cn(MENU_ITEM_CLASS_NAME, 'text-muted-foreground')}
            onClick={onRemoveWatermark}
            {...dialogIntent('watermark-upsell')}
          >
            <FormatContent
              format="mp4"
              label={m.meme_export_video_without_logo()}
              isLocked
            />
          </DropdownMenuItem>
        ) : null}
      </React.Fragment>
    )
  })
}

type MemeExportSubmenuProps = MemeExportMenuItemsProps & {
  className?: string
}

export const MemeExportSubmenu = ({
  mode,
  onExport,
  onRemoveWatermark,
  className
}: MemeExportSubmenuProps) => {
  const { icon: ModeIcon, label } = MEME_EXPORT_MODE_DISPLAY[mode]

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={cn(MENU_ITEM_CLASS_NAME, className)}>
        <ModeIcon />
        {label()}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <MemeExportMenuItems
          mode={mode}
          onExport={onExport}
          onRemoveWatermark={onRemoveWatermark}
        />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
