import type { WithDialog } from '~/@types/dialog'
import { MEME_FORMAT_EXPORT_LABELS } from '~/components/meme/meme-sheet'
import { WatermarkFrame } from '~/components/meme/watermark-frame'
import { WatermarkedVideoButton } from '~/components/meme/watermarked-video-button'
import { PremiumUpsellDialog } from '~/components/premium/premium-upsell-dialog'
import type {
  MemeExportMode,
  MemeExportSource,
  MemeWithVideo
} from '~/constants/meme'
import type { InsightsTracking } from '~/lib/algolia-insights'
import { m } from '~/paraglide/messages'

type WatermarkUpsellDialogProps = WithDialog<{
  meme: MemeWithVideo
  mode: MemeExportMode
  source: MemeExportSource
  tracking: InsightsTracking
}>

const HALF_LABEL_CLASS_NAME =
  'absolute top-2.5 left-2.5 rounded-full px-2.5 py-1 text-xs leading-none font-bold'

export const WatermarkUpsellDialog = ({
  open,
  onOpenChange,
  meme,
  mode,
  source,
  tracking
}: WatermarkUpsellDialogProps) => {
  return (
    <PremiumUpsellDialog
      open={open}
      onOpenChange={onOpenChange}
      surface="watermark"
      title={m.watermark_upsell_title()}
      description={m.watermark_upsell_description()}
      picture={
        <div className="grid size-full grid-cols-2 gap-0.5 bg-white">
          <div className="relative">
            <WatermarkFrame
              video={meme.video}
              isWatermarked
              className="size-full"
            />
            <span className={`${HALF_LABEL_CLASS_NAME} bg-black/65 text-white`}>
              {m.plan_free_title()}
            </span>
          </div>
          <div className="relative">
            <WatermarkFrame
              video={meme.video}
              isWatermarked={false}
              className="size-full"
            />
            <span
              className={`${HALF_LABEL_CLASS_NAME} bg-amber-500 text-black`}
            >
              {m.plan_premium_title()}
            </span>
          </div>
        </div>
      }
      secondaryAction={
        <WatermarkedVideoButton
          meme={meme}
          mode={mode}
          source={source}
          tracking={tracking}
          label={MEME_FORMAT_EXPORT_LABELS[mode].mp4()}
          onExported={() => {
            onOpenChange(false)
          }}
        />
      }
    />
  )
}
