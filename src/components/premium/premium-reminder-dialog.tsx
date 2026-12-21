import type { WithDialog } from '~/@types/dialog'
import { PremiumUpsellDialog } from '~/components/premium/premium-upsell-dialog'
import { m } from '~/paraglide/messages'

type PremiumReminderDialogProps = WithDialog

export const PremiumReminderDialog = ({
  open,
  onOpenChange
}: PremiumReminderDialogProps) => {
  return (
    <PremiumUpsellDialog
      open={open}
      onOpenChange={onOpenChange}
      surface="after-export"
      title={m.premium_reminder_title()}
      description={m.premium_reminder_description()}
      pictureSrc="/images/invitations/watermark.webp"
    />
  )
}
