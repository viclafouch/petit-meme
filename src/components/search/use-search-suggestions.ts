import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getLocale } from '~/paraglide/runtime'
import { listCategoriesQueryOpts } from '~/queries/category'
import { listMemesQueryOpts, listTrendingMemesQueryOpts } from '~/queries/meme'
import { buildSearchSuggestionGroups } from './search-suggestion-groups'

export const SEARCH_DEBOUNCE_MS = 300

type UseSearchSuggestionsParams = {
  query: string
  isEnabled?: boolean
}

export const useSearchSuggestions = ({
  query,
  isEnabled = true
}: UseSearchSuggestionsParams) => {
  const categoriesQuery = useQuery({
    ...listCategoriesQueryOpts(getLocale()),
    enabled: isEnabled
  })
  const trendingMemesQuery = useQuery({
    ...listTrendingMemesQueryOpts(),
    enabled: isEnabled && query === ''
  })
  const memesQuery = useQuery({
    ...listMemesQueryOpts({ query }),
    enabled: isEnabled && query !== '',
    placeholderData: keepPreviousData
  })

  const hasAnswer = query === '' || memesQuery.data !== undefined

  return {
    isPending:
      query !== '' && (memesQuery.isPending || memesQuery.isPlaceholderData),
    hasFailed: query !== '' && memesQuery.isError,
    groups: buildSearchSuggestionGroups({
      query: hasAnswer ? query : '',
      categories: categoriesQuery.data ?? [],
      trendingMemes: trendingMemesQuery.data ?? [],
      memes: memesQuery.data?.memes ?? [],
      queryID: memesQuery.data?.queryID,
      total: memesQuery.data?.total ?? 0
    })
  }
}
