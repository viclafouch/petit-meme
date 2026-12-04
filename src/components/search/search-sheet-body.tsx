import type React from 'react'
import { Search } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { DrawerClose } from '~/components/ui/drawer'
import { Input } from '~/components/ui/input'
import { m } from '~/paraglide/messages'
import { closeSearchSheet } from './search-sheet-handle'
import { SearchSuggestionContent } from './search-suggestion'
import {
  SUGGESTION_GROUP_CLASS_NAMES,
  SUGGESTION_HEADING_CLASS_NAMES,
  SUGGESTION_ITEM_CLASS_NAMES
} from './search-suggestion-classes'
import {
  SEARCH_GROUP_LABELS,
  type SearchSuggestion,
  type SearchSuggestionGroup
} from './search-suggestion-groups'
import { useSearchNavigation } from './use-search-navigation'

type SearchSheetBodyProps = {
  inputRef: React.RefObject<HTMLInputElement | null>
  inputValue: string
  onInputValueChange: (inputValue: string) => void
  groups: SearchSuggestionGroup[]
  isPending: boolean
}

export const SearchSheetBody = ({
  inputRef,
  inputValue,
  onInputValueChange,
  groups,
  isPending
}: SearchSheetBodyProps) => {
  const { showResults, selectSuggestion } = useSearchNavigation()

  const handleSelect = (suggestion: SearchSuggestion) => {
    closeSearchSheet()
    selectSuggestion(suggestion)
  }

  return (
    <>
      <search className="shrink-0 px-4 pt-2 pb-3">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            closeSearchSheet()
            showResults(inputValue.trim())
          }}
        >
          <div className="relative flex flex-1 items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground"
            />
            <Input
              ref={inputRef}
              className="h-11 rounded-full border-0 bg-secondary pr-4 pl-10 text-base text-foreground shadow-none focus-visible:ring-0 focus-visible:inset-ring focus-visible:inset-ring-ring dark:bg-secondary"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={inputValue}
              placeholder={m.search_placeholder()}
              aria-label={m.search_label()}
              onChange={(event) => {
                onInputValueChange(event.target.value)
              }}
            />
          </div>
          <DrawerClose render={<Button variant="ghost" />}>
            {m.common_cancel()}
          </DrawerClose>
        </form>
      </search>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px)+var(--drawer-keyboard-inset,0px))] transition-opacity aria-busy:opacity-60"
        aria-busy={isPending || undefined}
      >
        {groups.map((group) => {
          return (
            <section
              key={group.id}
              className={SUGGESTION_GROUP_CLASS_NAMES[group.layout]}
              aria-label={SEARCH_GROUP_LABELS[group.id]()}
            >
              <h2 className={SUGGESTION_HEADING_CLASS_NAMES[group.layout]}>
                {SEARCH_GROUP_LABELS[group.id]()}
              </h2>
              <ul>
                {group.items.map((suggestion) => {
                  return (
                    <li key={suggestion.id}>
                      <button
                        type="button"
                        className={SUGGESTION_ITEM_CLASS_NAMES[group.layout]}
                        data-kind={suggestion.kind}
                        onClick={() => {
                          handleSelect(suggestion)
                        }}
                      >
                        <SearchSuggestionContent suggestion={suggestion} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </>
  )
}
