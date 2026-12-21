import { MonitorDown } from 'lucide-react'
import type { WithDialog } from '~/@types/dialog'
import { InstallPictureDialog } from '~/components/install/install-picture-dialog'
import { useInstallApp } from '~/components/install/use-install-app'
import { PictureDialogDismiss } from '~/components/ui/picture-dialog'
import { m } from '~/paraglide/messages'

type InstallOfferDialogProps = WithDialog

export const InstallOfferDialog = ({
  open,
  onOpenChange
}: InstallOfferDialogProps) => {
  const { install } = useInstallApp()

  return (
    <InstallPictureDialog
      open={open}
      onOpenChange={onOpenChange}
      title={m.install_offer_title()}
      description={m.install_offer_description()}
    >
      <div className="flex flex-col gap-2">
        <button
          type="button"
          className="pill pill-brand min-h-12 w-full text-base"
          onClick={() => {
            onOpenChange(false)
            void install('export-dialog')
          }}
        >
          <MonitorDown aria-hidden="true" />
          {m.install_cta()}
        </button>
        <PictureDialogDismiss />
      </div>
    </InstallPictureDialog>
  )
}
