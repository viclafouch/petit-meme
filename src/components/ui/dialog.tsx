import React from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { mergeProps } from '@base-ui/react/merge-props'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'
import { cn } from '~/lib/utils'
import type { DialogPopupProps } from './dialog-popup'

const LazyDialogPopup = lazyComponent(async () => {
  const { DialogPopup } = await import('./dialog-popup')

  return DialogPopup
})

type DialogProps = DialogPrimitive.Root.Props

const Dialog = ({ ...props }: DialogProps) => {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

type DialogTriggerProps = DialogPrimitive.Trigger.Props

const DialogTrigger = ({ ...props }: DialogTriggerProps) => {
  return (
    <DialogPrimitive.Trigger
      data-slot="dialog-trigger"
      {...mergeProps(preloadOnIntent(LazyDialogPopup.preload), props)}
    />
  )
}

type DialogPortalProps = DialogPrimitive.Portal.Props

const DialogPortal = ({ ...props }: DialogPortalProps) => {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

type DialogCloseProps = DialogPrimitive.Close.Props

const DialogClose = ({ ...props }: DialogCloseProps) => {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

type DialogContentProps = DialogPopupProps

const DialogContent = (props: DialogContentProps) => {
  return (
    <DialogPortal>
      <React.Suspense fallback={null}>
        <LazyDialogPopup {...props} />
      </React.Suspense>
    </DialogPortal>
  )
}

DialogContent.preload = LazyDialogPopup.preload
DialogContent.intent = preloadOnIntent(LazyDialogPopup.preload)

type DialogHeaderProps = React.ComponentProps<'div'>

const DialogHeader = ({ className, ...props }: DialogHeaderProps) => {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-2', className)}
      {...props}
    />
  )
}

type DialogFooterProps = React.ComponentProps<'div'>

const DialogFooter = ({ className, ...props }: DialogFooterProps) => {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
        className
      )}
      {...props}
    />
  )
}

type DialogTitleProps = DialogPrimitive.Title.Props

const DialogTitle = ({ className, ...props }: DialogTitleProps) => {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('font-heading leading-none font-medium', className)}
      {...props}
    />
  )
}

type DialogDescriptionProps = DialogPrimitive.Description.Props

const DialogDescription = ({ className, ...props }: DialogDescriptionProps) => {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        'text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPortal,
  DialogTitle,
  DialogTrigger
}
