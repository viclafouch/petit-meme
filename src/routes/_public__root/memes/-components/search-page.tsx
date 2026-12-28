import React from 'react'
import { Search, X } from 'lucide-react'
import { useDebouncer } from '@tanstack/react-pacer'
import {
  getRouteApi,
  type LinkOptions,
  useRouter
} from '@tanstack/react-router'
import { SearchSuggestionContent } from '~/components/search/search-suggestion'
import {
  SUGGESTION_GROUP_CLASS_NAMES,
  SUGGESTION_HEADING_CLASS_NAMES,
  SUGGESTION_ITEM_CLASS_NAMES
} from '~/components/search/search-suggestion-classes'
import {
  SEARCH_GROUP_LABELS,
  type SearchSuggestion
} from '~/components/search/search-suggestion-groups'
import { SEARCH_FIELD_ID } from '~/components/search/use-focus-search-field'
import { useSearchNavigation } from '~/components/search/use-search-navigation'
import {
  SEARCH_DEBOUNCE_MS,
  useSearchSuggestions
} from '~/components/search/use-search-suggestions'
import { Input } from '~/components/ui/input'
import { SEARCH_QUERY_MAX_LENGTH } from '~/constants/search-params'
import { m } from '~/paraglide/messages'

const SEARCH_PATHNAME = '/memes/search' satisfies LinkOptions['to']

const searchRouteApi = getRouteApi('/_public__root/memes/search')

export const SearchPage = () => {
  const { query = '' } = searchRouteApi.useSearch()
  const navigate = searchRouteApi.useNavigate()
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [inputValue, setInputValue] = React.useState(query)
  const { groups, isPending, hasFailed } = useSearchSuggestions({ query })
  const { showResults, selectSuggestion } = useSearchNavigation()

  const writeQueryInAddress = (nextQuery: string) => {
    void navigate({
      search: { query: nextQuery === '' ? undefined : nextQuery },
      replace: true
    })
  }

  const addressDebouncer = useDebouncer(
    (nextQuery: string) => {
      const isLeaving = router.latestLocation.pathname !== SEARCH_PATHNAME

      if (!isLeaving) {
        writeQueryInAddress(nextQuery)
      }
    },
    { wait: SEARCH_DEBOUNCE_MS }
  )

  const handleSubmit = () => {
    const submittedQuery = inputValue.trim()
    addressDebouncer.cancel()

    if (submittedQuery === '') {
      return
    }

    writeQueryInAddress(submittedQuery)
    router.history.flush()
    showResults(submittedQuery)
  }

  const handleClear = () => {
    addressDebouncer.cancel()
    setInputValue('')
    writeQueryInAddress('')
    inputRef.current?.focus()
  }

  const handleSelect = (suggestion: SearchSuggestion) => {
    addressDebouncer.cancel()
    selectSuggestion(suggestion)
  }

  return (
    <div className="container pb-6 max-sm:px-3 lg:max-w-2xl lg:pt-10">
      <h1 className="sr-only">{m.search_label()}</h1>
      <search className="sticky top-(--navbar-space) z-(--z-controls) -mx-3 block bg-background px-3 py-2 sm:-mx-4 sm:px-4 lg:hidden">
        <form
          className="relative flex items-center"
          onSubmit={(event) => {
            event.preventDefault()
            handleSubmit()
          }}
        >
          <Search className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
          <Input
            ref={inputRef}
            id={SEARCH_FIELD_ID}
            className="h-11 rounded-full border-0 bg-secondary pr-12 pl-10 text-base text-foreground shadow-none focus-visible:ring-0 focus-visible:inset-ring focus-visible:inset-ring-ring dark:bg-secondary [&::-webkit-search-cancel-button]:hidden"
            type="search"
            name="query"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            value={inputValue}
            placeholder={m.search_placeholder()}
            aria-label={m.search_label()}
            onChange={(event) => {
              setInputValue(event.target.value)
              addressDebouncer.maybeExecute(event.target.value.trim())
            }}
          />
          {inputValue === '' ? null : (
            <button
              type="button"
              className="absolute right-0 grid size-11 touch-tap place-items-center rounded-full text-muted-foreground focus-visible:focus-ring [&_svg]:size-4"
              aria-label={m.search_clear()}
              onClick={handleClear}
            >
              <X />
            </button>
          )}
        </form>
      </search>
      <div
        className="pt-1 transition-opacity aria-busy:opacity-60"
        aria-busy={isPending || undefined}
      >
        {hasFailed ? (
          <p role="alert" className="px-2.5 py-3 text-sm">
            {m.error_search_timeout()}
          </p>
        ) : null}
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
    </div>
  )
}
