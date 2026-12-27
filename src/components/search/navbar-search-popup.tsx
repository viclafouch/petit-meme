import { Autocomplete } from '@base-ui/react/autocomplete'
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

type NavbarSearchPopupProps = {
  onSelect: (suggestion: SearchSuggestion) => void
}

export const NavbarSearchPopup = ({ onSelect }: NavbarSearchPopupProps) => {
  return (
    <Autocomplete.Portal>
      <Autocomplete.Positioner
        className="z-(--z-celebration) w-(--anchor-width) outline-none"
        sideOffset={8}
        align="start"
      >
        <Autocomplete.Popup className="max-h-[min(35rem,var(--available-height))] origin-(--transform-origin) overflow-y-auto overscroll-contain rounded-2xl bg-popover p-2 text-popover-foreground shadow-(--shadow-sheet) ring-1 ring-foreground/10 transition-[opacity,scale] duration-150 ease-out-strong data-ending-style:scale-98 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100">
          <Autocomplete.List>
            {(group: SearchSuggestionGroup) => {
              return (
                <Autocomplete.Group
                  key={group.id}
                  items={group.items}
                  className={SUGGESTION_GROUP_CLASS_NAMES[group.layout]}
                >
                  <Autocomplete.GroupLabel
                    className={SUGGESTION_HEADING_CLASS_NAMES[group.layout]}
                  >
                    {SEARCH_GROUP_LABELS[group.id]()}
                  </Autocomplete.GroupLabel>
                  <Autocomplete.Collection>
                    {(suggestion: SearchSuggestion) => {
                      return (
                        <Autocomplete.Item
                          key={suggestion.id}
                          value={suggestion}
                          className={SUGGESTION_ITEM_CLASS_NAMES[group.layout]}
                          data-kind={suggestion.kind}
                          onClick={() => {
                            onSelect(suggestion)
                          }}
                        >
                          <SearchSuggestionContent suggestion={suggestion} />
                        </Autocomplete.Item>
                      )
                    }}
                  </Autocomplete.Collection>
                </Autocomplete.Group>
              )
            }}
          </Autocomplete.List>
        </Autocomplete.Popup>
      </Autocomplete.Positioner>
    </Autocomplete.Portal>
  )
}
