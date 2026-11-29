import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import { cn } from '~/lib/utils'
import {
  POPUP_SIDE_SLIDE_CLASS,
  POPUP_SURFACE_CLASS,
  POPUP_ZOOM_CLASS
} from './popup-classes'

export type PopoverPopupProps = PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    'align' | 'alignOffset' | 'side' | 'sideOffset'
  >

export const PopoverPopup = ({
  className,
  align = 'center',
  alignOffset = 0,
  side = 'bottom',
  sideOffset = 4,
  ...props
}: PopoverPopupProps) => {
  return (
    <PopoverPrimitive.Positioner
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      className="isolate z-50"
    >
      <PopoverPrimitive.Popup
        data-slot="popover-content"
        className={cn(
          POPUP_SURFACE_CLASS,
          POPUP_SIDE_SLIDE_CLASS,
          POPUP_ZOOM_CLASS,
          'z-50 flex w-72 flex-col gap-4 p-4 text-sm outline-hidden',
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Positioner>
  )
}
