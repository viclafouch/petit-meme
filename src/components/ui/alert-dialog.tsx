import React from 'react'
import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog'
import { mergeProps } from '@base-ui/react/merge-props'
import { Button } from '~/components/ui/button'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'
import { cn } from '~/lib/utils'
import type { AlertDialogPopupProps } from './alert-dialog-popup'

const LazyAlertDialogPopup = lazyComponent(async () => {
  const { AlertDialogPopup } = await import('./alert-dialog-popup')

  return AlertDialogPopup
})

type AlertDialogProps = AlertDialogPrimitive.Root.Props

const AlertDialog = ({ ...props }: AlertDialogProps) => {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />
}

type AlertDialogTriggerProps = AlertDialogPrimitive.Trigger.Props

const AlertDialogTrigger = ({ ...props }: AlertDialogTriggerProps) => {
  return (
    <AlertDialogPrimitive.Trigger
      data-slot="alert-dialog-trigger"
      {...mergeProps(preloadOnIntent(LazyAlertDialogPopup.preload), props)}
    />
  )
}

type AlertDialogPortalProps = AlertDialogPrimitive.Portal.Props

const AlertDialogPortal = ({ ...props }: AlertDialogPortalProps) => {
  return (
    <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />
  )
}

type AlertDialogContentProps = AlertDialogPopupProps

const AlertDialogContent = (props: AlertDialogContentProps) => {
  return (
    <AlertDialogPortal>
      <React.Suspense fallback={null}>
        <LazyAlertDialogPopup {...props} />
      </React.Suspense>
    </AlertDialogPortal>
  )
}

AlertDialogContent.preload = LazyAlertDialogPopup.preload
AlertDialogContent.intent = preloadOnIntent(LazyAlertDialogPopup.preload)

type AlertDialogHeaderProps = React.ComponentProps<'div'>

const AlertDialogHeader = ({ className, ...props }: AlertDialogHeaderProps) => {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn(
        'grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-left',
        className
      )}
      {...props}
    />
  )
}

type AlertDialogFooterProps = React.ComponentProps<'div'>

const AlertDialogFooter = ({ className, ...props }: AlertDialogFooterProps) => {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        'flex flex-col-reverse gap-2 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end',
        className
      )}
      {...props}
    />
  )
}

type AlertDialogTitleProps = AlertDialogPrimitive.Title.Props

const AlertDialogTitle = ({ className, ...props }: AlertDialogTitleProps) => {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn('font-heading text-lg font-medium', className)}
      {...props}
    />
  )
}

type AlertDialogDescriptionProps = AlertDialogPrimitive.Description.Props

const AlertDialogDescription = ({
  className,
  ...props
}: AlertDialogDescriptionProps) => {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn(
        'text-sm text-balance text-muted-foreground md:text-pretty *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
        className
      )}
      {...props}
    />
  )
}

type AlertDialogActionProps = React.ComponentProps<typeof Button>

const AlertDialogAction = ({ className, ...props }: AlertDialogActionProps) => {
  return (
    <Button
      data-slot="alert-dialog-action"
      className={cn(className)}
      {...props}
    />
  )
}

type AlertDialogCancelProps = AlertDialogPrimitive.Close.Props &
  Pick<React.ComponentProps<typeof Button>, 'variant' | 'size'>

const AlertDialogCancel = ({
  className,
  variant = 'outline',
  size = 'default',
  ...props
}: AlertDialogCancelProps) => {
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-cancel"
      className={cn(className)}
      render={<Button variant={variant} size={size} />}
      {...props}
    />
  )
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger
}
