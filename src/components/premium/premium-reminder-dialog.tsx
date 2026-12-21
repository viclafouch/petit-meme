import React from 'react'
import { Crown } from 'lucide-react'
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
import { Button } from '~/components/ui/button'
import { m } from '~/paraglide/messages'

type PremiumReminderDialogProps = WithDialog

export const PremiumReminderDialog = ({
  open,
  onOpenChange
}: PremiumReminderDialogProps) => {
  const ctaRef = React.useRef<HTMLAnchorElement>(null)
  const hasWelcomeOffer = useWelcomeOffer()

  useTrackInvitationShown(open, 'after-export')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-sm overflow-hidden p-0"
        initialFocus={ctaRef}
      >
        <div className="relative flex flex-col items-center gap-4 px-6 pb-6 pt-8">
          <div className="absolute inset-0 bg-linear-to-b from-amber-500/10 via-transparent to-transparent" />
          <div className="relative size-24 shrink-0">
            <img
              src="/images/roll-safe.png"
              alt=""
              aria-hidden="true"
              width={96}
              height={96}
              className="size-full object-contain drop-shadow-lg"
            />
          </div>
          <div className="relative flex flex-col items-center gap-1.5">
            <DialogHeader className="gap-1 text-center">
              <DialogTitle className="flex items-center justify-center gap-2 text-lg font-bold tracking-tight">
                <Crown
                  className="size-5 text-amber-500 shrink-0"
                  aria-hidden="true"
                />
                {m.premium_reminder_title()}
              </DialogTitle>
              <DialogDescription className="text-sm text-center text-balance">
                {m.premium_reminder_description()}
              </DialogDescription>
            </DialogHeader>
          </div>
          <PremiumPrice
            hasWelcomeOffer={hasWelcomeOffer}
            className="relative items-center text-center text-3xl *:justify-center"
          />
          <div className="relative flex flex-col gap-2 w-full pt-1">
            <PremiumUpgradeLink
              ref={ctaRef}
              surface="after-export"
              onNavigate={() => {
                onOpenChange(false)
              }}
            />
            <Button
              variant="ghost"
              size="lg"
              className="w-full text-muted-foreground"
              onClick={() => {
                onOpenChange(false)
              }}
            >
              {m.common_not_now()}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
