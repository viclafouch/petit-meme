import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox'
import { cn } from '~/lib/utils'
import {
  POPUP_SIDE_SLIDE_CLASS,
  POPUP_SURFACE_CLASS,
  POPUP_ZOOM_CLASS
} from './popup-classes'

export type ComboboxPopupProps = ComboboxPrimitive.Popup.Props &
  Pick<
    ComboboxPrimitive.Positioner.Props,
    'side' | 'align' | 'sideOffset' | 'alignOffset' | 'anchor'
  >

export const ComboboxPopup = ({
  className,
  side = 'bottom',
  sideOffset = 6,
  align = 'start',
  alignOffset = 0,
  anchor,
  ...props
}: ComboboxPopupProps) => {
  return (
    <ComboboxPrimitive.Positioner
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      anchor={anchor}
      className="isolate z-50"
    >
      <ComboboxPrimitive.Popup
        data-slot="combobox-content"
        data-chips={Boolean(anchor)}
        className={cn(
          POPUP_SURFACE_CLASS,
          POPUP_SIDE_SLIDE_CLASS,
          POPUP_ZOOM_CLASS,
          'group/combobox-content relative max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-[calc(var(--anchor-width)+--spacing(7))] overflow-hidden data-[chips=true]:min-w-(--anchor-width)',
          className
        )}
        {...props}
      />
    </ComboboxPrimitive.Positioner>
  )
}
