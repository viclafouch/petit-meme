import type { WithDialog } from '~/@types/dialog'
import { DialogClose } from '~/components/animate-ui/base/dialog'
import {
  getInstallGuide,
  type InstallGuideMethod
} from '~/components/install/install-guide'
import { InstallGuideSteps } from '~/components/install/install-guide-steps'
import { InstallPictureDialog } from '~/components/install/install-picture-dialog'
import { m } from '~/paraglide/messages'

type InstallAppDialogProps = WithDialog<{
  method: InstallGuideMethod
}>

export const InstallAppDialog = ({
  open,
  onOpenChange,
  method
}: InstallAppDialogProps) => {
  const guide = getInstallGuide(method)

  return (
    <InstallPictureDialog
      open={open}
      onOpenChange={onOpenChange}
      title={m.install_guide_title()}
      description={guide.description}
    >
      <InstallGuideSteps steps={guide.steps} />
      <DialogClose className="pill pill-brand min-h-12 w-full text-base">
        {m.install_guide_done()}
      </DialogClose>
    </InstallPictureDialog>
  )
}
