import type { WithDialog } from '~/@types/dialog'
import { PremiumUpsellDialog } from '~/components/premium/premium-upsell-dialog'
import { Button } from '~/components/ui/button'
import { FREE_CAPS } from '~/helpers/cap'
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
      title={m.export_upsell_title({ cap: FREE_CAPS.export })}
      description={m.export_upsell_description()}
      secondaryAction={
        <Button
          variant="ghost"
          size="lg"
          className="w-full text-muted-foreground"
          onClick={() => {
            onOpenChange(false)
          }}
        >
          {m.export_upsell_wait()}
        </Button>
      }
    />
  )
}
