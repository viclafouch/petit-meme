import type React from 'react'
import type { WithDialog } from '~/@types/dialog'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '~/components/animate-ui/base/dialog'
import { m } from '~/paraglide/messages'

type PictureDialogProps = WithDialog<{
  pictureSrc?: string
  picture?: React.ReactNode
  pictureOverlay?: React.ReactNode
  title: string
  description: string
  children: React.ReactNode
}>

export const PictureDialog = ({
  open,
  onOpenChange,
  pictureSrc,
  picture,
  pictureOverlay,
  title,
  description,
  children
}: PictureDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="block max-h-(--max-height-dialog) max-w-sm overflow-x-hidden overflow-y-auto overscroll-contain p-0"
        closeClassName="top-3 right-3 grid size-8 place-items-center rounded-full bg-black/55 text-white opacity-100 after:absolute after:-inset-1.5"
      >
        <div
          aria-hidden="true"
          className="relative aspect-2/1 w-full overflow-hidden bg-muted"
        >
          {picture ?? (
            <img
              src={pictureSrc}
              alt=""
              decoding="async"
              className="size-full object-cover object-top"
            />
          )}
          {pictureOverlay}
        </div>
        <div className="flex flex-col gap-4 px-5 pt-5 pb-4 xs:gap-5">
          <DialogHeader className="gap-1 space-y-0 text-left">
            <DialogTitle className="font-bricolage text-dialog-title leading-heading font-bold tracking-tight text-balance">
              {title}
            </DialogTitle>
            <DialogDescription className="text-balance">
              {description}
            </DialogDescription>
          </DialogHeader>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export const PictureDialogDismiss = () => {
  return (
    <DialogClose className="pill min-h-12 w-full bg-transparent text-base text-muted-foreground">
      {m.common_not_now()}
    </DialogClose>
  )
}
