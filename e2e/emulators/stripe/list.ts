import type { Stripe } from 'stripe'
import { invalidRequest, resourceMissing } from './errors'
import { type FormFields, readInteger, readString } from './form'

const DEFAULT_LIST_LIMIT = 10
const MAX_LIST_LIMIT = 100

type ListParams<TItem> = {
  items: readonly TItem[]
  fields: FormFields
  url: string
}

type CursorListParams<TItem> = ListParams<TItem> & {
  objectName: string
}

const readLimit = (fields: FormFields) => {
  const limit = readInteger(fields, 'limit') ?? DEFAULT_LIST_LIMIT

  if (limit < 1 || limit > MAX_LIST_LIMIT) {
    throw invalidRequest(
      `Invalid limit: must be between 1 and ${MAX_LIST_LIMIT}`,
      'limit'
    )
  }

  return limit
}

export const toList = <TItem extends { id: string }>({
  items,
  fields,
  url,
  objectName
}: CursorListParams<TItem>): Stripe.ApiList<TItem> => {
  const limit = readLimit(fields)
  const startingAfter = readString(fields, 'starting_after')
  const newestFirst = items.toReversed()
  const cursorIndex = newestFirst.findIndex((item) => {
    return item.id === startingAfter
  })

  if (startingAfter !== undefined && cursorIndex === -1) {
    throw resourceMissing(objectName, startingAfter, 'starting_after')
  }

  const start = cursorIndex + 1

  return {
    object: 'list',
    data: newestFirst.slice(start, start + limit),
    has_more: start + limit < newestFirst.length,
    url
  }
}

export const toSearchResult = <TItem>({
  items,
  fields,
  url
}: ListParams<TItem>): Stripe.ApiSearchResult<TItem> => {
  const limit = readLimit(fields)
  const page = readString(fields, 'page')
  const start = page === undefined ? 0 : Number(page)

  if (!Number.isInteger(start) || start < 0) {
    throw invalidRequest(`Invalid page: ${page}`, 'page')
  }

  const newestFirst = items.toReversed()
  const hasMore = start + limit < newestFirst.length

  return {
    object: 'search_result',
    data: newestFirst.slice(start, start + limit),
    has_more: hasMore,
    next_page: hasMore ? String(start + limit) : null,
    url
  }
}
