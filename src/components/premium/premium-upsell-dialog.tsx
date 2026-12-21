import type React from 'react'
import { CircleCheck } from 'lucide-react'
import type { WithDialog } from '~/@types/dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '~/components/animate-ui/base/dialog'
import { PremiumPrice } from '~/components/premium/premium-price'
import { PremiumUpgradeLink } from '~/components/premium/premium-upgrade-link'
import { useTrackInvitationShown } from '~/components/premium/use-track-invitation-shown'
import { useWelcomeOffer } from '~/components/premium/use-welcome-offer'
import { getPremiumBenefits } from '~/constants/plan'
import type { PremiumSurface } from '~/lib/premium-analytics'
import { m } from '~/paraglide/messages'

const UPSELL_IMAGE_PATHNAME = '/images/premium-upsell.webp'

type PremiumUpsellDialogProps = WithDialog<{
  surface: PremiumSurface
  title: string
  description: string
  secondaryAction?: React.ReactNode
}>

export const PremiumUpsellDialog = ({
  open,
  onOpenChange,
  surface,
  title,
  description,
  secondaryAction
}: PremiumUpsellDialogProps) => {
  const hasWelcomeOffer = useWelcomeOffer()

  useTrackInvitationShown(open, surface)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dialog max-w-md overflow-x-hidden overflow-y-auto overscroll-contain p-0">
        <img
          src={UPSELL_IMAGE_PATHNAME}
          alt=""
          aria-hidden="true"
          className="h-48 w-full object-cover object-top"
        />
        <div className="flex flex-col gap-5 px-6 pt-5 pb-6">
          <DialogHeader className="gap-1.5 text-left">
            <DialogTitle className="font-bricolage text-2xl leading-heading font-bold tracking-tight text-balance">
              {title}
            </DialogTitle>
            <DialogDescription className="text-sm text-pretty">
              {description}
            </DialogDescription>
          </DialogHeader>
          <ul
            className="flex flex-col gap-2"
            aria-label={m.premium_benefits_label()}
          >
            {getPremiumBenefits().map((benefit) => {
              return (
                <li key={benefit} className="flex items-start gap-2.5 text-sm">
                  <CircleCheck
                    className="mt-0.5 size-4 shrink-0 text-amber-500"
                    aria-hidden="true"
                  />
                  {benefit}
                </li>
              )
            })}
          </ul>
          <PremiumPrice
            hasWelcomeOffer={hasWelcomeOffer}
            className="text-4xl"
          />
          <div className="flex flex-col gap-2">
            <PremiumUpgradeLink
              surface={surface}
              onNavigate={() => {
                onOpenChange(false)
              }}
            />
            {secondaryAction}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
