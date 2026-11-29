import type { Stripe } from 'stripe'
import { notEmulated } from './errors'

type SearchClause = {
  isNegated: boolean
  field: 'email' | 'name' | 'metadata'
  metadataKey: string
  value: string
}

const SEARCH_CLAUSE =
  /\s*(?<negation>-)?(?<field>email|name|metadata\["(?<metadataKey>(?:[^"\\]|\\.)*)"\]):"(?<value>(?:[^"\\]|\\.)*)"\s*(?<joiner>AND\s+|$)/uy

const ESCAPED_CHARACTER = /\\(?<character>.)/gu

const unescapeSearchValue = (value: string) => {
  return value.replaceAll(ESCAPED_CHARACTER, '$<character>')
}

const toSearchField = (field: string) => {
  return field === 'email' || field === 'name' ? field : 'metadata'
}

export const parseSearchQuery = (query: string) => {
  const clauseMatcher = new RegExp(SEARCH_CLAUSE.source, 'uy')
  const clauses: SearchClause[] = []

  while (clauseMatcher.lastIndex < query.length) {
    const match = clauseMatcher.exec(query)?.groups

    if (match?.field === undefined || match.value === undefined) {
      throw notEmulated(`does not parse the customer search query ${query}`)
    }

    clauses.push({
      isNegated: match.negation === '-',
      field: toSearchField(match.field),
      metadataKey: unescapeSearchValue(match.metadataKey ?? ''),
      value: unescapeSearchValue(match.value)
    })

    if (match.joiner === '') {
      break
    }
  }

  return clauses
}

const matchHasClauseValue = (
  customer: Stripe.Customer,
  { field, metadataKey, value }: SearchClause
) => {
  if (field === 'metadata') {
    return customer.metadata[metadataKey] === value
  }

  return (customer[field] ?? '').toLowerCase() === value.toLowerCase()
}

export const matchIsSearchResult = (
  customer: Stripe.Customer,
  clauses: readonly SearchClause[]
) => {
  return clauses.every((clause) => {
    return matchHasClauseValue(customer, clause) !== clause.isNegated
  })
}
