import type {
  IndexSettings,
  RemoveWordsIfNoResults
} from '@algolia/client-search'
import { parseFilters } from './filters'
import {
  type AlgoliaRecord,
  readFacetNames,
  readSearchableAttributes,
  readSortCriterion,
  readStrings
} from './settings'
import {
  matchToken,
  type QueryWord,
  type TokenMatch,
  toQueryWords,
  tokenize
} from './text'

type WordMatch = TokenMatch & { rank: number; position: number }

type RankedRecord = { record: AlgoliaRecord; matches: WordMatch[] }

type Comparator = (first: RankedRecord, second: RankedRecord) => number

const POSITIONS_PER_VALUE = 1000

const DEFAULT_RANKING = [
  'typo',
  'geo',
  'words',
  'filters',
  'proximity',
  'attribute',
  'exact',
  'custom'
] as const satisfies readonly string[]

const compareWordMatches = (first: WordMatch, second: WordMatch) => {
  return (
    first.typos - second.typos ||
    first.rank - second.rank ||
    first.position - second.position ||
    Number(second.isExact) - Number(first.isExact)
  )
}

type RecordToken = { normalized: string; rank: number; position: number }

const tokensBySettingsAndRecord = new WeakMap<
  IndexSettings,
  WeakMap<AlgoliaRecord, RecordToken[]>
>()

const tokenizeRecord = (
  record: AlgoliaRecord,
  settings: IndexSettings
): RecordToken[] => {
  return readSearchableAttributes(settings, record).flatMap(
    ({ name, rank, isOrdered }) => {
      return readStrings(record[name]).flatMap((value, valueIndex) => {
        return tokenize(value, valueIndex * POSITIONS_PER_VALUE).map(
          (token) => {
            return {
              normalized: token.normalized,
              rank,
              position: isOrdered ? token.position : 0
            }
          }
        )
      })
    }
  )
}

const readRecordTokens = (record: AlgoliaRecord, settings: IndexSettings) => {
  const tokensByRecord =
    tokensBySettingsAndRecord.get(settings) ??
    new WeakMap<AlgoliaRecord, RecordToken[]>()
  const cached = tokensByRecord.get(record)

  if (cached) {
    return cached
  }

  const tokens = tokenizeRecord(record, settings)
  tokensByRecord.set(record, tokens)
  tokensBySettingsAndRecord.set(settings, tokensByRecord)

  return tokens
}

type RecordWordMatch = WordMatch | null

const bestMatchByRecordAndWord = new WeakMap<
  RecordToken[],
  Map<string, RecordWordMatch>
>()

const findBestMatch = (
  tokens: RecordToken[],
  queryWord: QueryWord
): RecordWordMatch => {
  const [best] = tokens
    .flatMap(({ normalized, rank, position }) => {
      const match = matchToken(queryWord, normalized)

      return match ? [{ ...match, rank, position }] : []
    })
    .toSorted(compareWordMatches)

  return best ?? null
}

const readRecordBestMatch = (tokens: RecordToken[], queryWord: QueryWord) => {
  const key = `${queryWord.isPrefix ? 'prefix' : 'word'}:${queryWord.word}`
  const matchByWord =
    bestMatchByRecordAndWord.get(tokens) ?? new Map<string, RecordWordMatch>()

  if (!matchByWord.has(key)) {
    matchByWord.set(key, findBestMatch(tokens, queryWord))
    bestMatchByRecordAndWord.set(tokens, matchByWord)
  }

  return matchByWord.get(key) ?? null
}

const matchRecordWords = (
  record: AlgoliaRecord,
  settings: IndexSettings,
  queryWords: QueryWord[]
) => {
  const tokens = readRecordTokens(record, settings)

  return queryWords.flatMap((queryWord) => {
    const best = readRecordBestMatch(tokens, queryWord)

    return best ? [best] : []
  })
}

const sumOf = (matches: WordMatch[], read: (match: WordMatch) => number) => {
  return matches.reduce((total, match) => {
    return total + read(match)
  }, 0)
}

const countTypos = ({ matches }: RankedRecord) => {
  return sumOf(matches, ({ typos }) => {
    return typos
  })
}

const countExactWords = ({ matches }: RankedRecord) => {
  return sumOf(matches, ({ isExact }) => {
    return Number(isExact)
  })
}

const readBestMatch = ({ matches }: RankedRecord) => {
  return matches.toSorted((first, second) => {
    return first.rank - second.rank || first.position - second.position
  })[0]
}

const compareAttributes: Comparator = (first, second) => {
  const firstBest = readBestMatch(first)
  const secondBest = readBestMatch(second)

  if (!firstBest || !secondBest) {
    return 0
  }

  return (
    firstBest.rank - secondBest.rank || firstBest.position - secondBest.position
  )
}

const TEXTUAL_CRITERIA = new Map<string, Comparator | null>([
  [
    'typo',
    (first, second) => {
      return countTypos(first) - countTypos(second)
    }
  ],
  ['geo', null],
  [
    'words',
    (first, second) => {
      return second.matches.length - first.matches.length
    }
  ],
  ['filters', null],
  ['proximity', null],
  ['attribute', compareAttributes],
  [
    'exact',
    (first, second) => {
      return countExactWords(second) - countExactWords(first)
    }
  ]
])

const compareAttributeValues = (first: unknown, second: unknown) => {
  if (typeof first === 'number' && typeof second === 'number') {
    return first - second
  }

  if (typeof first === 'string' && typeof second === 'string') {
    return first.localeCompare(second)
  }

  return 0
}

const buildSortComparator = (criterion: string): Comparator => {
  const { name, isDescending } = readSortCriterion(criterion)

  return (first, second) => {
    const firstValue = first.record[name]
    const secondValue = second.record[name]

    if (firstValue === undefined || secondValue === undefined) {
      return (
        Number(firstValue === undefined) - Number(secondValue === undefined)
      )
    }

    const comparison = compareAttributeValues(firstValue, secondValue)

    return isDescending ? -comparison : comparison
  }
}

const buildRankingComparator = (settings: IndexSettings): Comparator => {
  const ranking: readonly string[] = settings.ranking ?? DEFAULT_RANKING
  const comparators = ranking.flatMap((criterion): Comparator[] => {
    if (criterion === 'custom') {
      return (settings.customRanking ?? []).map(buildSortComparator)
    }

    if (!TEXTUAL_CRITERIA.has(criterion)) {
      return [buildSortComparator(criterion)]
    }

    const comparator = TEXTUAL_CRITERIA.get(criterion)

    return comparator ? [comparator] : []
  })

  return (first, second) => {
    const decisive = comparators.find((comparator) => {
      return comparator(first, second) !== 0
    })

    return decisive ? decisive(first, second) : 0
  }
}

type RankParams = {
  records: AlgoliaRecord[]
  settings: IndexSettings
  query?: string | undefined
  filters?: string | undefined
  optionalWords?: string[] | undefined
  removeWordsIfNoResults?: RemoveWordsIfNoResults | undefined
}

const buildFilterPredicate = (
  filters: string | undefined,
  settings: IndexSettings
) => {
  if (filters === undefined || filters.trim() === '') {
    return () => {
      return true
    }
  }

  return parseFilters(filters, readFacetNames(settings))
}

export const rankRecords = ({
  records,
  settings,
  query = '',
  filters,
  optionalWords = [],
  removeWordsIfNoResults
}: RankParams) => {
  const queryWords = toQueryWords(query)
  const optional = new Set(
    toQueryWords(optionalWords.join(' ')).map(({ word }) => {
      return word
    })
  )
  const isQueryOptional =
    queryWords.length > 0 &&
    queryWords.every(({ word }) => {
      return optional.has(word)
    })
  const candidates = records
    .filter(buildFilterPredicate(filters, settings))
    .map((record) => {
      return { record, matches: matchRecordWords(record, settings, queryWords) }
    })
  const everyWordMatched = candidates.filter(({ matches }) => {
    return matches.length === queryWords.length
  })
  const isEveryWordOptional =
    isQueryOptional ||
    (everyWordMatched.length === 0 &&
      removeWordsIfNoResults === 'allOptional' &&
      queryWords.length > 1)
  const matched = isEveryWordOptional
    ? candidates.filter(({ matches }) => {
        return matches.length > 0
      })
    : everyWordMatched

  return {
    queryWords,
    records: matched
      .toSorted(buildRankingComparator(settings))
      .map(({ record }) => {
        return record
      })
  }
}
