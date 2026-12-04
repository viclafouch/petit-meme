import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer'

export const accountDrawerHandle = DrawerPrimitive.createHandle()

export const closeAccountDrawer = () => {
  accountDrawerHandle.close()
}
