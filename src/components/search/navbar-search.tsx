import React from 'react'
import { Search, X } from 'lucide-react'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { mergeProps } from '@base-ui/react/merge-props'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useMatch } from '@tanstack/react-router'
import { Kbd } from '~/components/ui/kbd'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { useIsLargeScreen } from '~/hooks/use-is-large-screen'
import { useResettableState } from '~/hooks/use-resettable-state'
import { lazyComponent } from '~/lib/lazy-component'
import { m } from '~/paraglide/messages'
import type { SearchSuggestion } from './search-suggestion-groups'
import { useSearchNavigation } from './use-search-navigation'
import {
  SEARCH_DEBOUNCE_MS,
  useSearchSuggestions
} from './use-search-suggestions'

const LazyNavbarSearchPopup = lazyComponent(async () => {
  const { NavbarSearchPopup } = await import('./navbar-search-popup')

  return NavbarSearchPopup
})

const searchPopupIntent = preloadOnIntent(LazyNavbarSearchPopup.preload)

const LazyNavbarSearchHotkeys = lazyComponent(async () => {
  const { NavbarSearchHotkeys } = await import('./navbar-search-hotkeys')

  return NavbarSearchHotkeys
})

const useCurrentQuery = () => {
  const categoryMatch = useMatch({
    from: '/_public__root/memes/_library/category/$slug',
    shouldThrow: false
  })

  const searchMatch = useMatch({
    from: '/_public__root/memes/search',
    shouldThrow: false
  })

  return (categoryMatch ?? searchMatch)?.search.query ?? ''
}

export const NavbarSearch = () => {
  const currentQuery = useCurrentQuery()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const highlightedRef = React.useRef<SearchSuggestion | undefined>(undefined)
  const [inputValue, setInputValue] = useResettableState(currentQuery)
  const [isOpen, setIsOpen] = React.useState(false)
  const [hasOpenedSuggestions, setHasOpenedSuggestions] = React.useState(false)
  const [debouncedValue] = useDebouncedValue(inputValue, {
    wait: SEARCH_DEBOUNCE_MS
  })
  const { groups } = useSearchSuggestions({
    query: debouncedValue.trim(),
    isEnabled: isOpen
  })
  const { showResults, selectSuggestion } = useSearchNavigation()
  const isLargeScreen = useIsLargeScreen()

  const focusSearch = () => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }

  const changeSuggestionsOpen = (nextIsOpen: boolean) => {
    setIsOpen(nextIsOpen)

    if (nextIsOpen) {
      setHasOpenedSuggestions(true)
    }
  }

  const closeAndBlur = () => {
    setIsOpen(false)
    inputRef.current?.blur()
  }

  const handleSelect = (suggestion: SearchSuggestion) => {
    closeAndBlur()

    if (suggestion.kind === 'category') {
      setInputValue('')
    }

    selectSuggestion(suggestion)
  }

  return (
    <search className="min-w-0 flex-1">
      {isLargeScreen ? (
        <React.Suspense fallback={null}>
          <LazyNavbarSearchHotkeys onFocusSearch={focusSearch} />
        </React.Suspense>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          closeAndBlur()
          showResults(inputValue.trim())
        }}
      >
        <Autocomplete.Root
          items={groups}
          filter={null}
          value={inputValue}
          onValueChange={(nextValue, details) => {
            if (details.reason !== 'item-press') {
              setInputValue(nextValue)
            }
          }}
          open={isOpen && groups.length > 0}
          onOpenChange={changeSuggestionsOpen}
          onItemHighlighted={(suggestion: SearchSuggestion | undefined) => {
            highlightedRef.current = suggestion
          }}
          openOnInputClick
          itemToStringValue={(item: SearchSuggestion) => {
            return item.kind === 'category' ? item.category.title : inputValue
          }}
        >
          <div className="relative flex h-10 items-center rounded-full bg-secondary inset-ring inset-ring-foreground/6 transition-[background-color,box-shadow] focus-within:bg-background focus-within:ring-4 focus-within:ring-ring/25 focus-within:inset-ring-ring">
            <Search className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
            <Autocomplete.Input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              placeholder={m.search_placeholder()}
              aria-label={m.search_label()}
              className="size-full rounded-[inherit] bg-transparent pr-11 pl-10 text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
              {...mergeProps(searchPopupIntent, {
                onFocus: () => {
                  changeSuggestionsOpen(true)
                }
              })}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.nativeEvent.isComposing &&
                  !highlightedRef.current
                ) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
            />
            {inputValue === '' ? (
              <Kbd
                className="absolute right-3 pointer-coarse:hidden"
                aria-hidden="true"
              >
                /
              </Kbd>
            ) : (
              <Autocomplete.Clear
                className="absolute right-1 grid size-8 place-items-center rounded-full text-muted-foreground focus-visible:focus-ring mouse:hover:bg-foreground/10 mouse:hover:text-foreground [&_svg]:size-4"
                aria-label={m.search_clear()}
                onClick={() => {
                  setInputValue('')
                }}
              >
                <X />
              </Autocomplete.Clear>
            )}
          </div>
          {hasOpenedSuggestions ? (
            <React.Suspense fallback={null}>
              <LazyNavbarSearchPopup onSelect={handleSelect} />
            </React.Suspense>
          ) : null}
        </Autocomplete.Root>
      </form>
    </search>
  )
}
