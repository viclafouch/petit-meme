import React from 'react'
import { AudioLines, Crown, Play } from 'lucide-react'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { Link } from '@tanstack/react-router'
import {
  MEME_EXPORT_MODE_DISPLAY,
  MEME_FORMAT_EXPORT_LABELS
} from '~/components/meme/meme-sheet'
import { WatermarkFrame } from '~/components/meme/watermark-frame'
import { useWelcomeOffer } from '~/components/premium/use-welcome-offer'
import { Badge } from '~/components/ui/badge'
import type { MemeExportMode, MemeWithVideo } from '~/constants/meme'
import { FREE_CAPS } from '~/helpers/cap'
import { formatClockDuration } from '~/helpers/duration'
import { formatFullMonthlyPrice, formatWelcomePrice } from '~/helpers/premium'
import {
  type PremiumSurface,
  trackPremiumInvitationShown,
  trackPremiumLinkClicked
} from '~/lib/premium-analytics'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'

type ExportChoice = 'watermarked' | 'original' | 'sound'

type ExportChoiceDisplay = {
  title: () => string
  detail: () => string
  premiumSurface: PremiumSurface | null
}

const EXPORT_CHOICES = {
  watermarked: {
    title: m.meme_export_choice_video,
    detail: m.meme_export_choice_with_logo,
    premiumSurface: null
  },
  original: {
    title: m.meme_export_choice_video,
    detail: m.meme_export_choice_without_logo,
    premiumSurface: 'watermark'
  },
  sound: {
    title: m.meme_export_choice_sound,
    detail: m.meme_export_choice_as_mp3,
    premiumSurface: 'sound'
  }
} as const satisfies Record<ExportChoice, ExportChoiceDisplay>

const EXPORT_CHOICE_KEYS = [
  'watermarked',
  'original',
  'sound'
] as const satisfies readonly ExportChoice[]

const ACTION_CLASS_NAME = 'pill pill-brand min-h-12 w-full text-base'

type ExportPreviewProps = {
  meme: MemeWithVideo
  choice: ExportChoice
}

const ExportPreview = ({ meme, choice }: ExportPreviewProps) => {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto aspect-video max-h-[30dvh] w-full max-w-lg shrink-0 overflow-hidden rounded-2xl"
    >
      <WatermarkFrame
        video={meme.video}
        isWatermarked={choice === 'watermarked'}
        className="absolute inset-0"
      />
      <Badge
        variant="black"
        size="sm"
        className="absolute top-2 left-2 font-semibold tabular-nums"
      >
        <Play className="fill-current" />
        {formatClockDuration(meme.video.duration, getLocale())}
      </Badge>
      <div
        data-shown={choice === 'sound'}
        className="absolute inset-0 grid place-items-center bg-linear-150 from-emerald-400 to-emerald-600 text-white transition-opacity duration-(--duration-base) ease-out-strong data-[shown=false]:opacity-0 motion-reduce:transition-none"
      >
        <AudioLines className="size-16" />
      </div>
    </div>
  )
}

type ExportChoicesProps = {
  choice: ExportChoice
  onChoiceChange: (choice: ExportChoice) => void
}

const ExportChoices = ({ choice, onChoiceChange }: ExportChoicesProps) => {
  return (
    <RadioGroup
      value={choice}
      onValueChange={onChoiceChange}
      data-choice={choice}
      aria-label={m.meme_export_choice_label()}
      className="group/choices relative isolate grid w-full grid-cols-3 rounded-2xl bg-secondary p-1"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 z-(--z-behind) w-[calc((100%-0.5rem)/3)] rounded-xl bg-background shadow-sm transition-[translate] duration-(--duration-base) ease-out-strong group-data-[choice=original]/choices:translate-x-full group-data-[choice=sound]/choices:translate-x-[200%] motion-reduce:transition-none"
      />
      {EXPORT_CHOICE_KEYS.map((key) => {
        const { title, detail, premiumSurface } = EXPORT_CHOICES[key]

        return (
          <Radio.Root
            key={key}
            value={key}
            className="flex min-h-13 cursor-pointer touch-tap flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-muted-foreground transition-[color,scale] duration-(--duration-fast) ease-out-strong focus-visible:focus-ring active:scale-(--scale-press) data-checked:text-foreground mouse:hover:text-foreground"
          >
            <span className="relative text-sm font-semibold">
              {title()}
              {premiumSurface === null ? null : (
                <>
                  <Crown
                    aria-hidden="true"
                    className="absolute inset-y-0 left-full my-auto ml-1 size-3.5 fill-current text-amber-600 dark:text-amber-400"
                  />
                  <span className="sr-only">{m.premium_badge()}</span>
                </>
              )}
            </span>
            <span className="text-xs">{detail()}</span>
          </Radio.Root>
        )
      })}
    </RadioGroup>
  )
}

type PremiumPriceNoteProps = {
  hasWelcomeOffer: boolean
}

const PremiumPriceNote = ({ hasWelcomeOffer }: PremiumPriceNoteProps) => {
  const fullPrice = formatFullMonthlyPrice(getLocale())

  if (!hasWelcomeOffer) {
    return m.meme_export_premium_note({ price: fullPrice })
  }

  return (
    <>
      <strong className="font-semibold text-amber-700 dark:text-amber-400">
        {m.welcome_offer_banner_short({
          price: formatWelcomePrice(getLocale())
        })}
      </strong>
      {m.meme_export_offer_then({ price: fullPrice })}
    </>
  )
}

type FreeExportPickerProps = {
  mode: MemeExportMode
  meme: MemeWithVideo
  isPending: boolean
  onExportVideo: () => void
  onLeave: () => void
}

export const FreeExportPicker = ({
  mode,
  meme,
  isPending,
  onExportVideo,
  onLeave
}: FreeExportPickerProps) => {
  const [choice, setChoice] = React.useState<ExportChoice>('watermarked')
  const trackedSurfacesRef = React.useRef(new Set<PremiumSurface>())
  const hasWelcomeOffer = useWelcomeOffer()
  const { premiumSurface } = EXPORT_CHOICES[choice]
  const { icon: ModeIcon } = MEME_EXPORT_MODE_DISPLAY[mode]

  const handleChoiceChange = (nextChoice: ExportChoice) => {
    const nextSurface = EXPORT_CHOICES[nextChoice].premiumSurface

    setChoice(nextChoice)

    if (nextSurface !== null && !trackedSurfacesRef.current.has(nextSurface)) {
      trackedSurfacesRef.current.add(nextSurface)
      trackPremiumInvitationShown(nextSurface)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ExportPreview meme={meme} choice={choice} />
      <ExportChoices choice={choice} onChoiceChange={handleChoiceChange} />
      <div className="flex flex-col gap-2">
        {premiumSurface === null ? (
          <button
            type="button"
            className={ACTION_CLASS_NAME}
            disabled={isPending}
            onClick={onExportVideo}
          >
            <ModeIcon />
            {MEME_FORMAT_EXPORT_LABELS[mode].mp4()}
          </button>
        ) : (
          <Link
            to="/pricing"
            className={ACTION_CLASS_NAME}
            onClick={() => {
              trackPremiumLinkClicked(premiumSurface)
              onLeave()
            }}
          >
            <Crown />
            {m.nav_upgrade_premium()}
          </Link>
        )}
        <p className="text-center text-xs text-muted-foreground">
          {premiumSurface === null ? (
            m.meme_export_free_note({ cap: FREE_CAPS.export })
          ) : (
            <PremiumPriceNote hasWelcomeOffer={hasWelcomeOffer} />
          )}
        </p>
      </div>
    </div>
  )
}
