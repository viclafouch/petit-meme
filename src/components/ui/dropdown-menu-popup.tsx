import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { cn } from '~/lib/utils'
import {
  POPUP_FADE_CLASS,
  POPUP_SIDE_SLIDE_CLASS,
  POPUP_SURFACE_CLASS
} from './popup-classes'

export type DropdownMenuPopupProps = MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    'align' | 'alignOffset' | 'side' | 'sideOffset'
  >

export const DropdownMenuPopup = ({
  align = 'start',
  alignOffset = 0,
  side = 'bottom',
  sideOffset = 4,
  className,
  ...props
}: DropdownMenuPopupProps) => {
  return (
    <MenuPrimitive.Positioner
      className="isolate z-50 outline-none"
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
    >
      <MenuPrimitive.Popup
        data-slot="dropdown-menu-content"
        className={cn(
          POPUP_SURFACE_CLASS,
          POPUP_SIDE_SLIDE_CLASS,
          POPUP_FADE_CLASS,
          'z-50 max-h-(--available-height) w-(--anchor-width) min-w-32 overflow-x-hidden overflow-y-auto p-1 outline-none data-closed:overflow-hidden',
          className
        )}
        {...props}
      />
    </MenuPrimitive.Positioner>
  )
}
