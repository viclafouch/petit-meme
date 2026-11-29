import type { IndexSettings } from '@algolia/client-search'
import {
  ALGOLIA_PRIMARY_INDEX_SETTINGS,
  ALGOLIA_REPLICA_CUSTOM_RANKINGS
} from '~/constants/algolia'
import { locales } from '~/paraglide/runtime'
import { E2E_ENV } from '../../env'
import { refuseUnimplemented } from './api'

export type AlgoliaRecord = Record<string, unknown> & { objectID: string }

export type AlgoliaIndex = {
  records: Map<string, AlgoliaRecord>
  settings: IndexSettings
  replicas: string[]
  primary?: string
}

export const seedIndices = () => {
  const indices = new Map<string, AlgoliaIndex>()

  for (const locale of locales) {
    const primaryName = `${E2E_ENV.VITE_ALGOLIA_INDEX}_${locale}`
    const settings = structuredClone(ALGOLIA_PRIMARY_INDEX_SETTINGS[locale])
    const replicas = Object.entries(ALGOLIA_REPLICA_CUSTOM_RANKINGS).map(
      ([sort, customRanking]) => {
        return {
          name: `${primaryName}_replica_${sort}`,
          index: {
            records: new Map(),
            settings: { ...settings, customRanking: [...customRanking] },
            replicas: [],
            primary: primaryName
          } satisfies AlgoliaIndex
        }
      }
    )

    indices.set(primaryName, {
      records: new Map(),
      settings,
      replicas: replicas.map(({ name }) => {
        return name
      })
    })

    for (const { name, index } of replicas) {
      indices.set(name, index)
    }
  }

  return indices
}

export type SearchableAttribute = {
  name: string
  rank: number
  isOrdered: boolean
}

const UNORDERED_PATTERN = /^unordered\((?<name>[^)]+)\)$/u
const FACET_MODIFIER_PATTERN =
  /^(?:filterOnly|searchable|afterDistinct)\((?<name>[^)]+)\)$/u
const SORT_CRITERION_PATTERN = /^(?<order>asc|desc)\((?<name>[^)]+)\)$/u

export const readSearchableAttributes = (
  settings: IndexSettings,
  record: AlgoliaRecord
): SearchableAttribute[] => {
  if (!settings.searchableAttributes) {
    return Object.keys(record).map((name, rank) => {
      return { name, rank, isOrdered: false }
    })
  }

  return settings.searchableAttributes.flatMap((entry, rank) => {
    return entry.split(',').map((rawName) => {
      const name = rawName.trim()
      const unorderedName = UNORDERED_PATTERN.exec(name)?.groups?.name

      return {
        name: unorderedName ?? name,
        rank,
        isOrdered: unorderedName === undefined
      }
    })
  })
}

export const readFacetNames = (settings: IndexSettings) => {
  return new Set(
    (settings.attributesForFaceting ?? []).map((entry) => {
      return FACET_MODIFIER_PATTERN.exec(entry)?.groups?.name ?? entry
    })
  )
}

export const readSortCriterion = (criterion: string) => {
  const sort = SORT_CRITERION_PATTERN.exec(criterion)?.groups

  if (sort?.name === undefined) {
    return refuseUnimplemented(`the ranking criterion "${criterion}"`)
  }

  return { name: sort.name, isDescending: sort.order === 'desc' }
}

export const readStrings = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [value]
  }

  return Array.isArray(value) ? value.flatMap(readStrings) : []
}
