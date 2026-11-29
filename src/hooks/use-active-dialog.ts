import React from 'react'

type UseActiveDialogParams = {
  onClose?: () => void
}

export const useActiveDialog = <TDialog extends string>({
  onClose
}: UseActiveDialogParams = {}) => {
  const [activeDialog, setActiveDialog] = React.useState<TDialog | null>(null)

  const openDialog = (dialog: TDialog) => {
    setActiveDialog(dialog)
  }

  const closeDialog = () => {
    setActiveDialog(null)
    onClose?.()
  }

  const getDialogProps = (dialog: TDialog) => {
    return {
      isOpen: activeDialog === dialog,
      onOpenChange: (isOpen: boolean) => {
        if (isOpen) {
          openDialog(dialog)
        } else {
          closeDialog()
        }
      }
    }
  }

  return { activeDialog, openDialog, closeDialog, getDialogProps }
}
