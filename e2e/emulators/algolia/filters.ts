import { refuse, refuseUnimplemented } from './api'
import type { AlgoliaRecord } from './settings'

type Predicate = (record: AlgoliaRecord) => boolean

type FilterTerm = { kind: 'facet' | 'numeric'; predicate: Predicate }

type FilterKeyword = 'AND' | 'OR' | 'NOT'

const FILTER_TERM_PATTERN =
  /(?<attribute>[\w.]+)\s*(?:(?<operator><=|>=|!=|<|>|=)\s*(?<number>-?\d+(?:\.\d+)?)|:\s*(?:"(?<quoted>(?:[^"\\]|\\.)*)"|(?<bare>[^\s()"]+)))/uy
const FILTER_KEYWORD_PATTERN = /(?<keyword>AND|OR|NOT)(?=[\s(])/uy
const FILTER_SPACE_PATTERN = /\s*/uy
const ESCAPED_CHARACTER_PATTERN = /\\(?<escaped>.)/gu

const NUMERIC_OPERATORS = {
  '<': (value: number, bound: number) => {
    return value < bound
  },
  '<=': (value: number, bound: number) => {
    return value <= bound
  },
  '=': (value: number, bound: number) => {
    return value === bound
  },
  '!=': (value: number, bound: number) => {
    return value !== bound
  },
  '>=': (value: number, bound: number) => {
    return value >= bound
  },
  '>': (value: number, bound: number) => {
    return value > bound
  }
} as const satisfies Record<string, (value: number, bound: number) => boolean>

const matchIsNumericOperator = (
  operator: string
): operator is keyof typeof NUMERIC_OPERATORS => {
  return Object.hasOwn(NUMERIC_OPERATORS, operator)
}

const readFacetValues = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap(readFacetValues)
  }

  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return [String(value)]
  }

  return []
}

const readNumbers = (value: unknown): number[] => {
  if (Array.isArray(value)) {
    return value.flatMap(readNumbers)
  }

  return typeof value === 'number' ? [value] : []
}

type TermGroups = {
  attribute: string
  operator?: string | undefined
  number?: string | undefined
  quoted?: string | undefined
  bare?: string | undefined
}

type BuildTermParams = {
  groups: TermGroups
  isNegated: boolean
  facetNames: ReadonlySet<string>
}

const buildNumericTerm = ({ groups, isNegated }: BuildTermParams) => {
  const { attribute, operator = '', number } = groups

  if (isNegated) {
    return refuseUnimplemented('NOT before a numeric filter')
  }

  if (!matchIsNumericOperator(operator)) {
    return refuse(`filters: unknown operator ${operator}`)
  }

  const compare = NUMERIC_OPERATORS[operator]
  const bound = Number(number)

  return {
    kind: 'numeric',
    predicate: (record) => {
      return readNumbers(record[attribute]).some((value) => {
        return compare(value, bound)
      })
    }
  } satisfies FilterTerm
}

const buildFacetTerm = ({ groups, isNegated, facetNames }: BuildTermParams) => {
  const { attribute, quoted, bare } = groups

  if (attribute !== 'objectID' && !facetNames.has(attribute)) {
    return refuse(
      `filters: "${attribute}" is not in attributesForFaceting, Algolia cannot filter on it`
    )
  }

  const expected =
    quoted?.replaceAll(ESCAPED_CHARACTER_PATTERN, '$<escaped>') ?? bare ?? ''

  return {
    kind: 'facet',
    predicate: (record) => {
      const isMatched = readFacetValues(record[attribute]).includes(expected)

      return isMatched !== isNegated
    }
  } satisfies FilterTerm
}

const buildDisjunction = (terms: FilterTerm[], filters: string): Predicate => {
  const [firstTerm] = terms

  if (
    terms.some(({ kind }) => {
      return kind !== firstTerm?.kind
    })
  ) {
    return refuse(
      `filters: an OR group cannot mix facet and numeric filters: ${filters}`
    )
  }

  return (record) => {
    return terms.some(({ predicate }) => {
      return predicate(record)
    })
  }
}

export const parseFilters = (
  filters: string,
  facetNames: ReadonlySet<string>
): Predicate => {
  let cursor = 0

  const refuseSyntax = (reason: string): never => {
    return refuse(
      `filters: ${reason} at col ${cursor + 1}: ${filters} (the Algolia emulator reads groups joined by AND, each a term or a parenthesised OR of terms)`
    )
  }

  const skipSpaces = () => {
    FILTER_SPACE_PATTERN.lastIndex = cursor
    FILTER_SPACE_PATTERN.exec(filters)
    cursor = FILTER_SPACE_PATTERN.lastIndex
  }

  const readKeyword = (keyword: FilterKeyword) => {
    skipSpaces()
    FILTER_KEYWORD_PATTERN.lastIndex = cursor
    const match = FILTER_KEYWORD_PATTERN.exec(filters)

    if (match?.groups?.keyword !== keyword) {
      return false
    }

    cursor = FILTER_KEYWORD_PATTERN.lastIndex

    return true
  }

  const readCharacter = (character: string) => {
    skipSpaces()

    if (filters[cursor] !== character) {
      return false
    }

    cursor += 1

    return true
  }

  const readTerm = (): FilterTerm => {
    const isNegated = readKeyword('NOT')
    skipSpaces()
    FILTER_TERM_PATTERN.lastIndex = cursor
    const groups = FILTER_TERM_PATTERN.exec(filters)?.groups

    if (groups?.attribute === undefined) {
      return refuseSyntax('expected a filter')
    }

    cursor = FILTER_TERM_PATTERN.lastIndex
    const params = {
      groups: { ...groups, attribute: groups.attribute },
      isNegated,
      facetNames
    }

    return groups.operator === undefined
      ? buildFacetTerm(params)
      : buildNumericTerm(params)
  }

  const readGroup = (): Predicate => {
    if (!readCharacter('(')) {
      return readTerm().predicate
    }

    const terms = [readTerm()]

    while (readKeyword('OR')) {
      terms.push(readTerm())
    }

    if (!readCharacter(')')) {
      return refuseSyntax('expected ")"')
    }

    return buildDisjunction(terms, filters)
  }

  const groups = [readGroup()]

  while (readKeyword('AND')) {
    groups.push(readGroup())
  }

  skipSpaces()

  if (cursor < filters.length) {
    refuseSyntax('unexpected text')
  }

  return (record) => {
    return groups.every((predicate) => {
      return predicate(record)
    })
  }
}
