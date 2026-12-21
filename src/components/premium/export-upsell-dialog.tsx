import type { WithDialog } from '~/@types/dialog'
import { PremiumUpsellDialog } from '~/components/premium/premium-upsell-dialog'
import { m } from '~/paraglide/messages'

type ExportUpsellDialogProps = WithDialog

export const ExportUpsellDialog = ({
  open,
  onOpenChange
}: ExportUpsellDialogProps) => {
  return (
    <PremiumUpsellDialog
      open={open}
      onOpenChange={onOpenChange}
      surface="export-cap"
      title={m.export_upsell_title()}
      description={m.export_upsell_description()}
      pictureSrc="/images/invitations/export-limit.webp"
    />
  )
}
