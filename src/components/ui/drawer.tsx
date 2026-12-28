import React from 'react'
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer'
import { mergeProps } from '@base-ui/react/merge-props'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { useHistoryBack } from '~/hooks/use-history-back'
import { lazyComponent } from '~/lib/lazy-component'
import { cn } from '~/lib/utils'
import type { DrawerContextProps, DrawerPopupProps } from './drawer-popup'

const LazyDrawerPopup = lazyComponent(async () => {
  const { DrawerPopup } = await import('./drawer-popup')

  return DrawerPopup
})

const DrawerContext = React.createContext<DrawerContextProps | null>(null)

function useDrawer() {
  const context = React.useContext(DrawerContext)

  if (!context) {
    throw new Error('useDrawer must be used within a Drawer.')
  }

  return context
}

type DrawerProps = Omit<DrawerPrimitive.Root.Props, 'actionsRef'> & {
  showSwipeHandle?: boolean
}

const Drawer = ({
  modal = true,
  showSwipeHandle = false,
  snapPoints,
  swipeDirection = 'down',
  ...props
}: DrawerProps) => {
  const actionsRef = React.useRef<DrawerPrimitive.Root.Actions>(null)

  useHistoryBack(() => {
    actionsRef.current?.close()
  })

  const hasSnapPoints = snapPoints !== undefined && snapPoints.length > 0
  const contextValue = React.useMemo(() => {
    return { hasSnapPoints, modal, showSwipeHandle, swipeDirection }
  }, [hasSnapPoints, modal, showSwipeHandle, swipeDirection])

  return (
    <DrawerContext value={contextValue}>
      <DrawerPrimitive.Root
        data-slot="drawer"
        actionsRef={actionsRef}
        modal={modal}
        snapPoints={snapPoints}
        swipeDirection={swipeDirection}
        {...props}
      />
    </DrawerContext>
  )
}

type DrawerTriggerProps = DrawerPrimitive.Trigger.Props

const DrawerTrigger = ({ ...props }: DrawerTriggerProps) => {
  return (
    <DrawerPrimitive.Trigger
      data-slot="drawer-trigger"
      {...mergeProps(preloadOnIntent(LazyDrawerPopup.preload), props)}
    />
  )
}

type DrawerPortalProps = DrawerPrimitive.Portal.Props

const DrawerPortal = ({ ...props }: DrawerPortalProps) => {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />
}

type DrawerCloseProps = DrawerPrimitive.Close.Props

const DrawerClose = ({ ...props }: DrawerCloseProps) => {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />
}

type DrawerContentProps = Omit<DrawerPopupProps, keyof DrawerContextProps>

const DrawerContent = (props: DrawerContentProps) => {
  const drawerContext = useDrawer()

  return (
    <DrawerPortal data-slot="drawer-portal">
      <React.Suspense fallback={null}>
        <LazyDrawerPopup {...props} {...drawerContext} />
      </React.Suspense>
    </DrawerPortal>
  )
}

type DrawerHeaderProps = React.ComponentProps<'div'>

const DrawerHeader = ({ className, ...props }: DrawerHeaderProps) => {
  return (
    <div
      data-slot="drawer-header"
      className={cn(
        'flex shrink-0 flex-col gap-0.5 p-4 pb-0 group-data-[swipe-axis=y]/drawer-popup:text-center md:gap-1.5 md:text-left',
        className
      )}
      {...props}
    />
  )
}

type DrawerFooterProps = React.ComponentProps<'div'>

const DrawerFooter = ({ className, ...props }: DrawerFooterProps) => {
  return (
    <div
      data-slot="drawer-footer"
      className={cn('mt-auto flex shrink-0 flex-col gap-2 p-4 pt-0', className)}
      {...props}
    />
  )
}

type DrawerTitleProps = DrawerPrimitive.Title.Props

const DrawerTitle = ({ className, ...props }: DrawerTitleProps) => {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn('font-heading font-medium text-foreground', className)}
      {...props}
    />
  )
}

type DrawerDescriptionProps = DrawerPrimitive.Description.Props

const DrawerDescription = ({ className, ...props }: DrawerDescriptionProps) => {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn('text-sm text-balance text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Drawer,
  DrawerPortal,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription
}
