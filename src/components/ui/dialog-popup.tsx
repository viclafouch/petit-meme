import { XIcon } from 'lucide-react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { Button } from '~/components/ui/button'
import { trackOpenOverlay } from '~/lib/overlay-open'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'
import { MODAL_OVERLAY_CLASS, MODAL_SURFACE_CLASS } from './popup-classes'

type DialogOverlayProps = DialogPrimitive.Backdrop.Props

const DialogOverlay = ({ className, ...props }: DialogOverlayProps) => {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      ref={trackOpenOverlay}
      className={cn(MODAL_OVERLAY_CLASS, className)}
      {...props}
    />
  )
}

export type DialogPopupProps = DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}

export const DialogPopup = ({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPopupProps) => {
  return (
    <>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          MODAL_SURFACE_CLASS,
          'max-h-(--max-height-dialog) max-w-[calc(100%-2rem)] overflow-y-auto overscroll-contain text-sm sm:max-w-md',
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-4 right-4"
                size="icon-sm"
              />
            }
          >
            <XIcon />
            <span className="sr-only">{m.common_close()}</span>
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Popup>
    </>
  )
}
