import React from 'react'
import { Search } from 'lucide-react'
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer'
import { TAB_ITEM_CLASS } from '~/components/layout/tab-bar/tab-item-class'
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger
} from '~/components/ui/drawer'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'
import { m } from '~/paraglide/messages'
import { searchSheetHandle } from './search-sheet-handle'
import { useSearchSuggestions } from './use-search-suggestions'

const LazySearchSheetBody = lazyComponent(async () => {
  const { SearchSheetBody } = await import('./search-sheet-body')

  return SearchSheetBody
})

const SWIPE_BLUR_THRESHOLD_PX = 10

const blurInputWhenSwiped = (
  popup: HTMLDivElement | null,
  input: HTMLInputElement | null
) => {
  if (!popup) {
    return () => {}
  }

  const swipeObserver = new MutationObserver(() => {
    const swipeMovement = Number.parseFloat(
      popup.style.getPropertyValue('--drawer-swipe-movement-y')
    )

    if (swipeMovement > SWIPE_BLUR_THRESHOLD_PX) {
      input?.blur()
    }
  })

  swipeObserver.observe(popup, {
    attributes: true,
    attributeFilter: ['style']
  })

  return () => {
    swipeObserver.disconnect()
  }
}

export const SearchSheet = () => {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [inputValue, setInputValue] = React.useState('')
  const [isOpen, setIsOpen] = React.useState(false)
  const { groups, isPending } = useSearchSuggestions(inputValue, isOpen)

  return (
    <Drawer
      handle={searchSheetHandle}
      showSwipeHandle
      onOpenChange={setIsOpen}
      onOpenChangeComplete={(hasOpened) => {
        if (hasOpened) {
          inputRef.current?.focus({ preventScroll: true })
        }
      }}
    >
      <DrawerTrigger
        className={TAB_ITEM_CLASS}
        {...preloadOnIntent(LazySearchSheetBody.preload)}
      >
        <Search />
        {m.nav_search()}
      </DrawerTrigger>
      <DrawerPrimitive.VirtualKeyboardProvider>
        <DrawerContent
          showCloseButton={false}
          initialFocus={false}
          className="h-[calc(100dvh-6rem)]"
          ref={(popup) => {
            return blurInputWhenSwiped(popup, inputRef.current)
          }}
        >
          <DrawerTitle className="sr-only">{m.nav_search()}</DrawerTitle>
          <LazySearchSheetBody
            inputRef={inputRef}
            inputValue={inputValue}
            onInputValueChange={setInputValue}
            groups={groups}
            isPending={isPending}
          />
        </DrawerContent>
      </DrawerPrimitive.VirtualKeyboardProvider>
    </Drawer>
  )
}
