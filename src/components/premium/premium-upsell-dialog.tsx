import type React from 'react'
import { Check } from 'lucide-react'
import type { WithDialog } from '~/@types/dialog'
import { PremiumPrice } from '~/components/premium/premium-price'
import { PremiumUpgradeLink } from '~/components/premium/premium-upgrade-link'
import { useTrackInvitationShown } from '~/components/premium/use-track-invitation-shown'
import { useWelcomeOffer } from '~/components/premium/use-welcome-offer'
import {
  PictureDialog,
  PictureDialogDismiss
} from '~/components/ui/picture-dialog'
import { getPremiumBenefits } from '~/constants/plan'
import type { PremiumSurface } from '~/lib/premium-analytics'
import { m } from '~/paraglide/messages'

const PremiumBenefits = () => {
  return (
    <ul className="flex flex-col gap-2" aria-label={m.premium_benefits_label()}>
      {getPremiumBenefits().map((benefit) => {
        return (
          <li
            key={benefit}
            className="flex items-center gap-2.5 text-md font-medium"
          >
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-md bg-amber-500 text-black"
            >
              <Check className="size-3.5" strokeWidth={3} />
            </span>
            {benefit}
          </li>
        )
      })}
    </ul>
  )
}

type PremiumUpsellDialogProps = WithDialog<{
  surface: PremiumSurface
  title: string
  description: string
  pictureSrc?: string
  picture?: React.ReactNode
  secondaryAction?: React.ReactNode
}>

export const PremiumUpsellDialog = ({
  open,
  onOpenChange,
  surface,
  title,
  description,
  pictureSrc = '/images/premium-upsell.webp',
  picture,
  secondaryAction
}: PremiumUpsellDialogProps) => {
  const hasWelcomeOffer = useWelcomeOffer()

  useTrackInvitationShown(open, surface)

  return (
    <PictureDialog
      open={open}
      onOpenChange={onOpenChange}
      pictureSrc={pictureSrc}
      picture={picture}
      title={title}
      description={description}
    >
      <PremiumBenefits />
      <PremiumPrice
        hasWelcomeOffer={hasWelcomeOffer}
        className="text-3xl xs:text-4xl"
      />
      <div className="flex flex-col gap-2">
        <PremiumUpgradeLink
          surface={surface}
          onNavigate={() => {
            onOpenChange(false)
          }}
        />
        {secondaryAction ?? <PictureDialogDismiss />}
      </div>
    </PictureDialog>
  )
}
