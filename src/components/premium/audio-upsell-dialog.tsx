import type { WithDialog } from '~/@types/dialog'
import { MEME_FORMAT_EXPORT_LABELS } from '~/components/meme/meme-sheet'
import { useExportFollowUp } from '~/components/meme/use-export-follow-up'
import { WatermarkedVideoButton } from '~/components/meme/watermarked-video-button'
import { PremiumUpsellDialog } from '~/components/premium/premium-upsell-dialog'
import type { MemeExportMode, MemeExportSource } from '~/constants/meme'
import type { InsightsTracking } from '~/lib/algolia-insights'
import type { ExportableMeme } from '~/lib/meme-export'
import { m } from '~/paraglide/messages'

type AudioUpsellDialogProps = WithDialog<{
  meme: ExportableMeme
  mode: MemeExportMode
  source: MemeExportSource
  tracking: InsightsTracking
}>

export const AudioUpsellDialog = ({
  open,
  onOpenChange,
  meme,
  mode,
  source,
  tracking
}: AudioUpsellDialogProps) => {
  const { followUp } = useExportFollowUp()

  return (
    <PremiumUpsellDialog
      open={open}
      onOpenChange={onOpenChange}
      surface="sound"
      title={m.audio_upsell_title()}
      description={m.audio_upsell_description()}
      secondaryAction={
        <WatermarkedVideoButton
          meme={meme}
          mode={mode}
          source={source}
          tracking={tracking}
          label={MEME_FORMAT_EXPORT_LABELS[mode].mp4()}
          onExported={() => {
            onOpenChange(false)
            followUp()
          }}
        />
      }
    />
  )
}
