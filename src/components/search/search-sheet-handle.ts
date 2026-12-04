import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer'

export const searchSheetHandle = DrawerPrimitive.createHandle()

export const closeSearchSheet = () => {
  searchSheetHandle.close()
}
