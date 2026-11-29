import type React from 'react'
import type { DialogTriggerRender } from '~/@types/dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/ui/dialog'

type FormDialogProps = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  title: string
  description: string
  children: React.ReactNode
  isDescriptionHidden?: boolean
  trigger?: DialogTriggerRender
}

export const FormDialog = ({
  isOpen,
  onOpenChange,
  title,
  description,
  isDescriptionHidden = false,
  trigger,
  children
}: FormDialogProps) => {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {trigger ? <DialogTrigger render={trigger} /> : null}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription
            className={isDescriptionHidden ? 'sr-only' : undefined}
          >
            {description}
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
