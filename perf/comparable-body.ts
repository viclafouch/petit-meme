import { z } from 'zod'

const DAY_MS = 86_400_000
const ANCHOR_OFFSET_DIGITS = 6

const SIGNED_PLAYBACK_TOKEN = /bcdn_token=HS256-[\w-]+/gu
const SIGNED_PLAYBACK_EXPIRY = /([?&;]|%26)expires(=|%3D)\d+/gu
const SIGNED_FILE_TOKEN = /token=[\w-]{20,}/gu
const ALGOLIA_QUERY_ID_IN_HTML = /queryID:"[\da-f]{32}"/gu
const ALGOLIA_QUERY_ID_IN_SEROVAL_KEY =
  /"queryID"(,|:)("|\{"t":1,"s":")?[\da-f]{32}/gu
const ALGOLIA_QUERY_ID_IN_SEROVAL_VALUE = /\{"t":1,"s":"[\da-f]{32}"\}/gu
const HASHED_BUILD_ASSET =
  /\/assets\/[\w.-]+?-[\w-]{8}\.(js|css|woff2|png|svg|webp)/gu
const RENDER_TIMESTAMP_MS = /\b1[78]\d{11}\b/gu
const ISO_DATE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z/gu
const TIME_ELEMENT_WORDING = /<time dateTime="([^"]*)"[^>]*>[^<]*<\/time>/gu

const toDaysFromSeedDay = (date: string, seedDay: number) => {
  const offset = Date.parse(date) - seedDay
  const sign = offset >= 0 ? '+' : ''

  return `<anchor${sign}${(offset / DAY_MS).toFixed(ANCHOR_OFFSET_DIGITS)}d>`
}

export const replaceRunDependentValues = (body: string, seedDay: number) => {
  return body
    .replaceAll(SIGNED_PLAYBACK_TOKEN, 'bcdn_token=<token>')
    .replaceAll(SIGNED_PLAYBACK_EXPIRY, '$1expires$2<expires>')
    .replaceAll(SIGNED_FILE_TOKEN, 'token=<token>')
    .replaceAll(ALGOLIA_QUERY_ID_IN_HTML, 'queryID:"<query-id>"')
    .replaceAll(ALGOLIA_QUERY_ID_IN_SEROVAL_KEY, '"queryID"$1$2<query-id>')
    .replaceAll(ALGOLIA_QUERY_ID_IN_SEROVAL_VALUE, '{"t":1,"s":"<query-id>"}')
    .replaceAll(HASHED_BUILD_ASSET, '/assets/<asset>.$1')
    .replaceAll(RENDER_TIMESTAMP_MS, '<now>')
    .replaceAll(ISO_DATE, (date) => {
      return toDaysFromSeedDay(date, seedDay)
    })
    .replaceAll(TIME_ELEMENT_WORDING, '<time dateTime="$1"/>')
}

const SEROVAL_UNDEFINED = '{"t":2,"s":1}'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

const JSON_SCHEMA: z.ZodType<Json> = z.json()

const matchIsJsonObject = (value: Json): value is Record<string, Json> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const SEROVAL_PROPERTIES_SCHEMA = z.object({
  k: z.array(z.string()),
  v: z.array(JSON_SCHEMA)
})

const dropUndefinedSerovalProperties = (node: Json): Json => {
  if (Array.isArray(node)) {
    return node.map(dropUndefinedSerovalProperties)
  }

  if (!matchIsJsonObject(node)) {
    return node
  }

  const pruned = Object.fromEntries(
    Object.entries(node).map(([key, value]) => {
      return [key, dropUndefinedSerovalProperties(value)]
    })
  )
  const properties = SEROVAL_PROPERTIES_SCHEMA.safeParse(node.p)

  if (!properties.success) {
    return pruned
  }

  const kept = properties.data.k.flatMap((key, index) => {
    const value = properties.data.v[index] ?? null

    return JSON.stringify(value) === SEROVAL_UNDEFINED
      ? []
      : [[key, dropUndefinedSerovalProperties(value)] as const]
  })

  const originalProperties = node.p ?? null
  const otherProperties = matchIsJsonObject(originalProperties)
    ? originalProperties
    : {}

  return {
    ...pruned,
    p: {
      ...otherProperties,
      k: kept.map(([key]) => {
        return key
      }),
      v: kept.map(([, value]) => {
        return value
      })
    }
  }
}

const parseJson = (text: string) => {
  try {
    return JSON_SCHEMA.safeParse(JSON.parse(text))
  } catch {
    return null
  }
}

const dropUndefinedProperties = (text: string) => {
  const parsed = parseJson(text)

  return parsed?.success
    ? JSON.stringify(dropUndefinedSerovalProperties(parsed.data))
    : text
}

const NOT_FOUND = -1
const CLOSED_BOUNDARY = '<!--/$-->'

const findClosingTag = (html: string, from: number, tag: string) => {
  const pattern = new RegExp(`<${tag}[\\s>]|</${tag}>`, 'gu')
  pattern.lastIndex = from
  let depth = 0

  for (const match of html.matchAll(pattern)) {
    depth += match[0].startsWith('</') ? -1 : 1

    if (depth === 0) {
      return match.index
    }
  }

  return NOT_FOUND
}

const findBoundaryEnd = (html: string, from: number) => {
  const pattern = /<!--\$[?!]?-->|<!--\/\$-->/gu
  pattern.lastIndex = from
  let depth = 0

  for (const match of html.matchAll(pattern)) {
    depth += match[0] === CLOSED_BOUNDARY ? -1 : 1

    if (depth === 0) {
      return match.index
    }
  }

  return NOT_FOUND
}

const cutHiddenSegment = (html: string, segmentId: string) => {
  const segmentOpening = `<div hidden id="${segmentId}">`
  const segmentStart = html.indexOf(segmentOpening)
  const segmentEnd = findClosingTag(html, segmentStart, 'div')

  if (segmentStart === NOT_FOUND || segmentEnd === NOT_FOUND) {
    return null
  }

  return {
    content: html.slice(segmentStart + segmentOpening.length, segmentEnd),
    rest: html.slice(0, segmentStart) + html.slice(segmentEnd + '</div>'.length)
  }
}

const fillStreamedPlaceholders = (html: string) => {
  return [...html.matchAll(/\$RS\("(S:\d+)","(P:\d+)"\)/gu)].reduce(
    (resolved, [, segmentId = '', placeholderId = '']) => {
      const placeholder = `<template id="${placeholderId}"></template>`
      const segment = cutHiddenSegment(resolved, segmentId)

      if (!segment || !resolved.includes(placeholder)) {
        return resolved
      }

      return segment.rest.replace(placeholder, () => {
        return segment.content
      })
    },
    html
  )
}

const revealStreamedBoundaries = (html: string) => {
  return [...html.matchAll(/\$R[CR]\("(B:\d+)","(S:\d+)"/gu)].reduce(
    (resolved, [, boundaryId = '', segmentId = '']) => {
      const segment = cutHiddenSegment(resolved, segmentId)
      const boundaryStart = resolved.indexOf(
        `<!--$?--><template id="${boundaryId}"></template>`
      )

      if (!segment || boundaryStart === NOT_FOUND) {
        return resolved
      }

      const boundaryEnd = findBoundaryEnd(segment.rest, boundaryStart)

      if (boundaryEnd === NOT_FOUND) {
        return segment.rest
      }

      return `${segment.rest.slice(0, boundaryStart)}<!--$-->${segment.content}${segment.rest.slice(boundaryEnd)}`
    },
    fillStreamedPlaceholders(html)
  )
}

const HYDRATION_SCRIPT =
  /<script(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/gu

const keepRenderedMarkup = (html: string) => {
  return revealStreamedBoundaries(html).replaceAll(HYDRATION_SCRIPT, '')
}

export const toComparableBody = (text: string, contentType: string) => {
  if (contentType.includes('json')) {
    return dropUndefinedProperties(text)
  }

  return contentType.includes('html') ? keepRenderedMarkup(text) : text
}
