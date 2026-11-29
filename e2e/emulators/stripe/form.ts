import type { Stripe } from 'stripe'
import { invalidRequest, missingParam, notEmulated } from './errors'

type FormValue = string | FormValue[] | FormFields
export type FormFields = { [key: string]: FormValue }
type FormNode = { [key: string]: FormNode | string }

type FormEntry = {
  segments: readonly string[]
  value: string
  key: string
}

const FORM_KEY = /^(?<head>[^[\]]+)(?<rest>(?:\[[^[\]]*\])*)$/u
const FORM_KEY_SEGMENT = /\[(?<segment>[^[\]]*)\]/gu
const ARRAY_INDEX = /^\d+$/u
const INTEGER = /^-?\d+$/u

const insertFormEntry = (
  node: FormNode,
  { segments, value, key }: FormEntry
) => {
  const [segment = '', ...nextSegments] = segments
  const field = segment === '' ? String(Object.keys(node).length) : segment

  if (nextSegments.length === 0) {
    node[field] = value

    return
  }

  const child = node[field] ?? {}

  if (typeof child === 'string') {
    throw invalidRequest(`Invalid parameter: ${key}`, key)
  }

  node[field] = child
  insertFormEntry(child, { segments: nextSegments, value, key })
}

const matchIsArrayNode = (keys: readonly string[]) => {
  return (
    keys.length > 0 &&
    keys.every((key) => {
      return ARRAY_INDEX.test(key)
    })
  )
}

const toFormValue = (node: FormNode | string): FormValue => {
  if (typeof node === 'string') {
    return node
  }

  const keys = Object.keys(node)

  if (matchIsArrayNode(keys)) {
    return keys
      .toSorted((left, right) => {
        return Number(left) - Number(right)
      })
      .map((key) => {
        return toFormValue(node[key] ?? '')
      })
  }

  return Object.fromEntries(
    keys.map((key) => {
      return [key, toFormValue(node[key] ?? '')]
    })
  )
}

export const parseFormFields = (searchParams: URLSearchParams): FormFields => {
  const root: FormNode = {}

  for (const [key, value] of searchParams) {
    const match = FORM_KEY.exec(key)?.groups

    if (match?.head === undefined) {
      throw invalidRequest(`Invalid parameter: ${key}`, key)
    }

    const nestedSegments = Array.from(
      (match.rest ?? '').matchAll(FORM_KEY_SEGMENT),
      (segmentMatch) => {
        return segmentMatch.groups?.segment ?? ''
      }
    )
    insertFormEntry(root, {
      segments: [match.head, ...nestedSegments],
      value,
      key
    })
  }

  const fields = toFormValue(root)

  return typeof fields === 'string' || Array.isArray(fields) ? {} : fields
}

export const refuseUnhandledParams = (
  fields: FormFields,
  handled: readonly string[],
  where: string
) => {
  const unhandled = Object.keys(fields).find((key) => {
    return !handled.includes(key)
  })

  if (unhandled !== undefined) {
    throw notEmulated(
      `does not handle the \`${unhandled}\` parameter of ${where}`
    )
  }
}

export const readString = (fields: FormFields, key: string) => {
  const value = fields[key]

  if (value === undefined || typeof value === 'string') {
    return value
  }

  throw invalidRequest(`Invalid string: ${key}`, key)
}

export const readRequiredString = (fields: FormFields, key: string) => {
  const value = readString(fields, key)

  if (value === undefined || value === '') {
    throw missingParam(key)
  }

  return value
}

export const readBoolean = (fields: FormFields, key: string) => {
  const value = readString(fields, key)

  if (value === undefined) {
    return value
  }

  if (value !== 'true' && value !== 'false') {
    throw invalidRequest(`Invalid boolean: ${value}`, key)
  }

  return value === 'true'
}

export const readInteger = (fields: FormFields, key: string) => {
  const value = readString(fields, key)

  if (value === undefined) {
    return value
  }

  if (!INTEGER.test(value)) {
    throw invalidRequest(`Invalid integer: ${value}`, key)
  }

  return Number(value)
}

export const readFields = (fields: FormFields, key: string) => {
  const value = fields[key]

  if (value === undefined) {
    return value
  }

  if (typeof value === 'string' || Array.isArray(value)) {
    throw invalidRequest(`Invalid hash: ${key}`, key)
  }

  return value
}

const readList = (fields: FormFields, key: string) => {
  const value = fields[key]

  if (value === undefined || value === '') {
    return []
  }

  if (!Array.isArray(value)) {
    throw invalidRequest(`Invalid array: ${key}`, key)
  }

  return value
}

export const readStringList = (fields: FormFields, key: string) => {
  return readList(fields, key).map((value, index) => {
    if (typeof value !== 'string') {
      throw invalidRequest(`Invalid string: ${key}[${index}]`, key)
    }

    return value
  })
}

export const readFieldsList = (fields: FormFields, key: string) => {
  return readList(fields, key).map((value, index) => {
    if (typeof value === 'string' || Array.isArray(value)) {
      throw invalidRequest(`Invalid hash: ${key}[${index}]`, key)
    }

    return value
  })
}

export const mergeMetadata = (
  metadata: Stripe.Metadata,
  fields: FormFields,
  key = 'metadata'
): Stripe.Metadata => {
  const value = fields[key]

  if (value === undefined) {
    return metadata
  }

  if (value === '') {
    return {}
  }

  const update = Object.entries(readFields(fields, key) ?? {}).map(
    ([metadataKey, metadataValue]) => {
      if (typeof metadataValue !== 'string') {
        throw invalidRequest(`Invalid ${key}[${metadataKey}]`, key)
      }

      return [metadataKey, metadataValue] as const
    }
  )
  const removedKeys = new Set(
    update
      .filter(([, metadataValue]) => {
        return metadataValue === ''
      })
      .map(([metadataKey]) => {
        return metadataKey
      })
  )

  return Object.fromEntries(
    [...Object.entries(metadata), ...update].filter(([metadataKey]) => {
      return !removedKeys.has(metadataKey)
    })
  )
}

export const readExpand = (
  fields: FormFields,
  expandable: readonly string[],
  where: string
) => {
  const expand = readStringList(fields, 'expand')
  const unexpandable = expand.find((path) => {
    return !expandable.includes(path)
  })

  if (unexpandable !== undefined) {
    throw notEmulated(`does not expand \`${unexpandable}\` on ${where}`)
  }

  return new Set(expand)
}

export type RangeFilter = {
  gt?: number
  gte?: number
  lt?: number
  lte?: number
}

export const readRangeFilter = (
  fields: FormFields,
  key: string
): RangeFilter => {
  if (typeof fields[key] === 'string') {
    const exact = readInteger(fields, key)

    return { gte: exact, lte: exact }
  }

  const range = readFields(fields, key) ?? {}
  refuseUnhandledParams(range, ['gt', 'gte', 'lt', 'lte'], `the ${key} filter`)

  return {
    gt: readInteger(range, 'gt'),
    gte: readInteger(range, 'gte'),
    lt: readInteger(range, 'lt'),
    lte: readInteger(range, 'lte')
  }
}

export const matchIsWithinRange = (
  value: number,
  { gt, gte, lt, lte }: RangeFilter
) => {
  return (
    (gt === undefined || value > gt) &&
    (gte === undefined || value >= gte) &&
    (lt === undefined || value < lt) &&
    (lte === undefined || value <= lte)
  )
}
