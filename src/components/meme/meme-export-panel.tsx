import React from 'react'
import {
  LazyMemeExportDrawerBody,
  LazyMemeExportPopoverBody
} from '~/components/meme/lazy-meme-export-panel-body'
import { useIsPremium } from '~/components/premium/use-is-premium'
import { Drawer, DrawerContent, DrawerTrigger } from '~/components/ui/drawer'
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '~/components/ui/popover'
import type { MemeDerivedFormat } from '~/constants/bunny'
import type { MemeExportMode, MemeWithVideo } from '~/constants/meme'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { matchIsFormatLocked } from '~/helpers/premium'
import { useActionAfterClose } from '~/hooks/use-action-after-close'
import { useIsCoarsePointer } from '~/hooks/use-is-coarse-pointer'
import { warmExportCheckOnOpen } from '~/lib/export-check'

const useMemeExportSelection = (
  onExport: (format: MemeDerivedFormat) => void,
  onClose: () => void
) => {
  const isPremium = useIsPremium()
  const { runAfterClose, handleOpenChangeComplete } = useActionAfterClose()

  const handleSelectFormat = (format: MemeDerivedFormat) => {
    if (matchIsFormatLocked(format, isPremium)) {
      runAfterClose(() => {
        onExport(format)
      })
    } else {
      onExport(format)
    }

    onClose()
  }

  return { handleSelectFormat, handleOpenChangeComplete }
}

type MemeExportPanelProps = {
  mode: MemeExportMode
  meme: MemeWithVideo
  isPending: boolean
  onExport: (format: MemeDerivedFormat) => void
  render: React.ReactElement
  children: React.ReactNode
  align?: React.ComponentProps<typeof PopoverContent>['align']
}

export const MemeExportPanel = ({
  mode,
  meme,
  isPending,
  onExport,
  render,
  children,
  align = 'end'
}: MemeExportPanelProps) => {
  const isCoarsePointer = useIsCoarsePointer()
  const [isOpen, setIsOpen] = React.useState(false)

  const handleOpenChange = (nextIsOpen: boolean) => {
    setIsOpen(nextIsOpen)
    warmExportCheckOnOpen(nextIsOpen)
  }

  const handleClose = () => {
    setIsOpen(false)
  }

  const { handleSelectFormat, handleOpenChangeComplete } =
    useMemeExportSelection(onExport, handleClose)
  const bodyProps = {
    mode,
    meme,
    isPending,
    onSelectFormat: handleSelectFormat,
    onDone: handleClose
  }

  if (isCoarsePointer) {
    return (
      <Drawer
        showSwipeHandle
        open={isOpen}
        onOpenChange={handleOpenChange}
        onOpenChangeComplete={handleOpenChangeComplete}
      >
        <DrawerTrigger
          render={render}
          {...preloadOnIntent(LazyMemeExportDrawerBody.preload)}
        >
          {children}
        </DrawerTrigger>
        <DrawerContent>
          <LazyMemeExportDrawerBody {...bodyProps} />
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Popover
      open={isOpen}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <PopoverTrigger
        render={render}
        {...preloadOnIntent(LazyMemeExportPopoverBody.preload)}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        sideOffset={8}
        className="w-88 max-w-[calc(100vw-2rem)] gap-4 rounded-2xl p-4"
      >
        <LazyMemeExportPopoverBody {...bodyProps} />
      </PopoverContent>
    </Popover>
  )
}
