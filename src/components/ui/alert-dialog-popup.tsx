import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog'
import { trackOpenOverlay } from '~/lib/overlay-open'
import { cn } from '~/lib/utils'
import { MODAL_OVERLAY_CLASS, MODAL_SURFACE_CLASS } from './popup-classes'

type AlertDialogOverlayProps = AlertDialogPrimitive.Backdrop.Props

const AlertDialogOverlay = ({
  className,
  ...props
}: AlertDialogOverlayProps) => {
  return (
    <AlertDialogPrimitive.Backdrop
      data-slot="alert-dialog-overlay"
      ref={trackOpenOverlay}
      className={cn(MODAL_OVERLAY_CLASS, className)}
      {...props}
    />
  )
}

export type AlertDialogPopupProps = AlertDialogPrimitive.Popup.Props & {
  size?: 'default' | 'sm'
}

export const AlertDialogPopup = ({
  className,
  size = 'default',
  ...props
}: AlertDialogPopupProps) => {
  return (
    <>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Popup
        data-slot="alert-dialog-content"
        data-size={size}
        className={cn(
          MODAL_SURFACE_CLASS,
          'group/alert-dialog-content data-[size=default]:max-w-xs data-[size=sm]:max-w-xs data-[size=default]:sm:max-w-lg',
          className
        )}
        {...props}
      />
    </>
  )
}
