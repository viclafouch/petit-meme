import React from 'react'
import { Dialog as SheetPrimitive } from '@base-ui/react/dialog'
import { mergeProps } from '@base-ui/react/merge-props'
import { preloadOnIntent } from '~/components/ui/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'
import { cn } from '~/lib/utils'
import type { SheetPopupProps } from './sheet-popup'

const loadSheetPopup = async () => {
  return import('./sheet-popup')
}

const LazySheetPopup = lazyComponent(async () => {
  const { SheetPopup } = await loadSheetPopup()

  return SheetPopup
})

type SheetProps = SheetPrimitive.Root.Props

const Sheet = ({ ...props }: SheetProps) => {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

type SheetTriggerProps = SheetPrimitive.Trigger.Props

const SheetTrigger = ({ ...props }: SheetTriggerProps) => {
  return (
    <SheetPrimitive.Trigger
      data-slot="sheet-trigger"
      {...mergeProps(preloadOnIntent(loadSheetPopup), props)}
    />
  )
}

type SheetCloseProps = SheetPrimitive.Close.Props

const SheetClose = ({ ...props }: SheetCloseProps) => {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

type SheetPortalProps = SheetPrimitive.Portal.Props

const SheetPortal = ({ ...props }: SheetPortalProps) => {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

type SheetContentProps = SheetPopupProps

const SheetContent = (props: SheetContentProps) => {
  return (
    <SheetPortal>
      <React.Suspense fallback={null}>
        <LazySheetPopup {...props} />
      </React.Suspense>
    </SheetPortal>
  )
}

type SheetHeaderProps = React.ComponentProps<'div'>

const SheetHeader = ({ className, ...props }: SheetHeaderProps) => {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1.5 p-4', className)}
      {...props}
    />
  )
}

type SheetFooterProps = React.ComponentProps<'div'>

const SheetFooter = ({ className, ...props }: SheetFooterProps) => {
  return (
    <div
      data-slot="sheet-footer"
      className={cn('mt-auto flex flex-col gap-2 p-4', className)}
      {...props}
    />
  )
}

type SheetTitleProps = SheetPrimitive.Title.Props

const SheetTitle = ({ className, ...props }: SheetTitleProps) => {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('font-heading font-medium text-foreground', className)}
      {...props}
    />
  )
}

type SheetDescriptionProps = SheetPrimitive.Description.Props

const SheetDescription = ({ className, ...props }: SheetDescriptionProps) => {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
}
