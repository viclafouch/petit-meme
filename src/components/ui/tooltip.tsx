import React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import { preloadOnIntent } from '~/components/ui/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'
import type { TooltipPopupProps } from './tooltip-popup'

const loadTooltipPopup = async () => {
  return import('./tooltip-popup')
}

const LazyTooltipPopup = lazyComponent(async () => {
  const { TooltipPopup } = await loadTooltipPopup()

  return TooltipPopup
})

type TooltipProviderProps = TooltipPrimitive.Provider.Props

const TooltipProvider = ({ delay = 0, ...props }: TooltipProviderProps) => {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delay={delay}
      {...props}
    />
  )
}

type TooltipProps = TooltipPrimitive.Root.Props

const Tooltip = ({ ...props }: TooltipProps) => {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root data-slot="tooltip" {...props} />
    </TooltipProvider>
  )
}

type TooltipTriggerProps = TooltipPrimitive.Trigger.Props

const TooltipTrigger = ({ ...props }: TooltipTriggerProps) => {
  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      {...mergeProps(preloadOnIntent(loadTooltipPopup), props)}
    />
  )
}

type TooltipContentProps = TooltipPopupProps

const TooltipContent = (props: TooltipContentProps) => {
  return (
    <TooltipPrimitive.Portal>
      <React.Suspense fallback={null}>
        <LazyTooltipPopup {...props} />
      </React.Suspense>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger }
