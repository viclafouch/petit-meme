import type { AlertDialog } from '@base-ui/react/alert-dialog'
import type { Dialog } from '@base-ui/react/dialog'

export type WithDialog<TProps = unknown> = TProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export type DialogTriggerRender = Dialog.Trigger.Props['render']

export type AlertDialogTriggerRender = AlertDialog.Trigger.Props['render']
