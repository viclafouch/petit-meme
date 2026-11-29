import React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import { preloadOnIntent } from '~/components/ui/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'
import { cn } from '~/lib/utils'
import type { PopoverPopupProps } from './popover-popup'

const LazyPopoverPopup = lazyComponent(async () => {
  const { PopoverPopup } = await import('./popover-popup')

  return PopoverPopup
})

type PopoverProps = PopoverPrimitive.Root.Props

const Popover = ({ ...props }: PopoverProps) => {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

type PopoverTriggerProps = PopoverPrimitive.Trigger.Props

const PopoverTrigger = ({ ...props }: PopoverTriggerProps) => {
  return (
    <PopoverPrimitive.Trigger
      data-slot="popover-trigger"
      {...mergeProps(preloadOnIntent(LazyPopoverPopup.preload), props)}
    />
  )
}

type PopoverContentProps = PopoverPopupProps

const PopoverContent = (props: PopoverContentProps) => {
  return (
    <PopoverPrimitive.Portal>
      <React.Suspense fallback={null}>
        <LazyPopoverPopup {...props} />
      </React.Suspense>
    </PopoverPrimitive.Portal>
  )
}

type PopoverTitleProps = PopoverPrimitive.Title.Props

const PopoverTitle = ({ className, ...props }: PopoverTitleProps) => {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn('font-medium', className)}
      {...props}
    />
  )
}

type PopoverDescriptionProps = PopoverPrimitive.Description.Props

const PopoverDescription = ({
  className,
  ...props
}: PopoverDescriptionProps) => {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={cn('text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger
}
