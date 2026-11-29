import type {
  HighlightResult,
  HighlightResultOption
} from '@algolia/client-search'

export type Token = {
  normalized: string
  start: number
  end: number
  position: number
}

export type QueryWord = { word: string; isPrefix: boolean }

export type TokenMatch = {
  typos: number
  isExact: boolean
  matchedLength: number
}

const MIN_WORD_SIZE_FOR_ONE_TYPO = 4
const MIN_WORD_SIZE_FOR_TWO_TYPOS = 8

const LIGATURES = new Map([
  ['œ', 'oe'],
  ['æ', 'ae'],
  ['ß', 'ss']
])

const WORD_PATTERN = /[\p{L}\p{N}]+/gu

const normalizeText = (text: string) => {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll(/[œæß]/gu, (ligature) => {
      return LIGATURES.get(ligature) ?? ligature
    })
}

export const tokenize = (text: string, firstPosition = 0): Token[] => {
  return [...text.matchAll(WORD_PATTERN)].map((match, index) => {
    return {
      normalized: normalizeText(match[0]),
      start: match.index,
      end: match.index + match[0].length,
      position: firstPosition + index
    }
  })
}

const countAllowedTypos = (word: string) => {
  if (word.length >= MIN_WORD_SIZE_FOR_TWO_TYPOS) {
    return 2
  }

  return word.length >= MIN_WORD_SIZE_FOR_ONE_TYPO ? 1 : 0
}

const countTypos = (first: string, second: string) => {
  let beforePrevious: number[] = []
  let previous = Array.from({ length: second.length + 1 }, (_, column) => {
    return column
  })

  for (let row = 1; row <= first.length; row += 1) {
    const current = [row]

    for (let column = 1; column <= second.length; column += 1) {
      const cost = first[row - 1] === second[column - 1] ? 0 : 1
      const distance = Math.min(
        (previous[column] ?? Number.POSITIVE_INFINITY) + 1,
        (current[column - 1] ?? Number.POSITIVE_INFINITY) + 1,
        (previous[column - 1] ?? Number.POSITIVE_INFINITY) + cost
      )
      const isTransposition =
        row > 1 &&
        column > 1 &&
        first[row - 1] === second[column - 2] &&
        first[row - 2] === second[column - 1]

      current.push(
        isTransposition
          ? Math.min(
              distance,
              (beforePrevious[column - 2] ?? Number.POSITIVE_INFINITY) + 1
            )
          : distance
      )
    }

    beforePrevious = previous
    previous = current
  }

  return previous[second.length] ?? Number.POSITIVE_INFINITY
}

const listPrefixLengths = (
  word: string,
  allowedTypos: number,
  token: string
) => {
  return Array.from({ length: allowedTypos * 2 + 1 }, (_, index) => {
    return word.length - allowedTypos + index
  }).filter((length) => {
    return length > 0 && length <= token.length
  })
}

export const matchToken = (
  { word, isPrefix }: QueryWord,
  token: string
): TokenMatch | null => {
  if (token === word) {
    return { typos: 0, isExact: true, matchedLength: token.length }
  }

  if (isPrefix && token.startsWith(word)) {
    return { typos: 0, isExact: false, matchedLength: word.length }
  }

  const allowedTypos = countAllowedTypos(word)
  const lengths = isPrefix
    ? listPrefixLengths(word, allowedTypos, token)
    : [token.length]
  const [best] = lengths
    .map((length) => {
      return {
        typos: countTypos(word, token.slice(0, length)),
        isExact: false,
        matchedLength: length
      }
    })
    .filter(({ typos }) => {
      return typos <= allowedTypos
    })
    .toSorted((first, second) => {
      return first.typos - second.typos
    })

  return best ?? null
}

export const toQueryWords = (query: string): QueryWord[] => {
  const words = [
    ...new Set(
      tokenize(query).map(({ normalized }) => {
        return normalized
      })
    )
  ]

  return words.map((word, index) => {
    return { word, isPrefix: index === words.length - 1 }
  })
}

const HTML_ESCAPES = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;']
])

const escapeHtml = (text: string) => {
  return text.replaceAll(/[&<>"']/gu, (character) => {
    return HTML_ESCAPES.get(character) ?? character
  })
}

const toOriginalLength = (original: string, normalizedLength: number) => {
  const length = Array.from({ length: original.length }, (_, index) => {
    return index + 1
  }).find((candidate) => {
    return (
      normalizeText(original.slice(0, candidate)).length >= normalizedLength
    )
  })

  return length ?? original.length
}

type HighlightedToken = { start: number; end: number; words: string[] }

const findHighlightedTokens = (text: string, queryWords: QueryWord[]) => {
  return tokenize(text).map((token) => {
    const matches = queryWords.flatMap((queryWord) => {
      const match = matchToken(queryWord, token.normalized)

      return match ? [{ ...match, word: queryWord.word }] : []
    })
    const longest = Math.max(
      0,
      ...matches.map(({ matchedLength }) => {
        return matchedLength
      })
    )
    const original = text.slice(token.start, token.end)

    return {
      token,
      highlighted:
        matches.length === 0
          ? null
          : ({
              start: token.start,
              end: token.start + toOriginalLength(original, longest),
              words: matches.map(({ word }) => {
                return word
              })
            } satisfies HighlightedToken)
    }
  })
}

const highlightText = (
  text: string,
  queryWords: QueryWord[]
): HighlightResultOption => {
  const tokens = findHighlightedTokens(text, queryWords)
  const highlights = tokens.flatMap(({ highlighted }) => {
    return highlighted ? [highlighted] : []
  })
  const matchedWords = [
    ...new Set(
      highlights.flatMap(({ words }) => {
        return words
      })
    )
  ]
  const { html, cursor } = highlights.reduce(
    (built, { start, end }) => {
      return {
        html: `${built.html}${escapeHtml(text.slice(built.cursor, start))}<em>${escapeHtml(text.slice(start, end))}</em>`,
        cursor: end
      }
    },
    { html: '', cursor: 0 }
  )
  const value = `${html}${escapeHtml(text.slice(cursor))}`

  if (matchedWords.length === 0) {
    return { value, matchLevel: 'none', matchedWords: [] }
  }

  return {
    value,
    matchLevel: matchedWords.length === queryWords.length ? 'full' : 'partial',
    matchedWords,
    fullyHighlighted: tokens.every(({ token, highlighted }) => {
      return highlighted?.end === token.end
    })
  }
}

export const highlightValue = (
  value: unknown,
  queryWords: QueryWord[]
): HighlightResult | null => {
  if (typeof value === 'string') {
    return highlightText(value, queryWords)
  }

  if (!Array.isArray(value)) {
    return null
  }

  return value.flatMap((item) => {
    const highlight = highlightValue(item, queryWords)

    return highlight === null ? [] : [highlight]
  })
}
