import type { TaskStatus } from '@algolia/client-search'
import { HTTP_STATUS } from '~/constants/http'
import { AlgoliaApiError, refuse } from './api'
import { type AlgoliaIndex, seedIndices } from './settings'

const INDEXING_DELAY_MS = 20

export type AlgoliaStore = ReturnType<typeof createAlgoliaStore>

export const createAlgoliaStore = () => {
  const indices = seedIndices()
  const taskStatuses = new Map<number, TaskStatus>()
  let lastTaskId = 0
  let searchRequestCount = 0
  let lastPublishedAt = 0

  const readIndex = (indexName: string) => {
    const index = indices.get(indexName)

    if (index === undefined) {
      throw new AlgoliaApiError(HTTP_STATUS.NOT_FOUND, 'Index does not exist')
    }

    return index
  }

  const readRecords = (index: AlgoliaIndex) => {
    const recordsOwner =
      index.primary === undefined
        ? index
        : (indices.get(index.primary) ?? index)

    return [...recordsOwner.records.values()]
  }

  const ensureIndex = (indexName: string) => {
    const existing = indices.get(indexName)

    if (existing) {
      return existing
    }

    const created: AlgoliaIndex = {
      records: new Map(),
      settings: {},
      replicas: []
    }
    indices.set(indexName, created)

    return created
  }

  const refuseReplicaWrite = (indexName: string) => {
    const primaryName = indices.get(indexName)?.primary

    if (primaryName !== undefined) {
      refuse(
        `Index ${indexName} is a replica of ${primaryName}: records are written to the primary`
      )
    }
  }

  const enqueueTask = (apply: () => void) => {
    lastTaskId += 1
    const taskId = lastTaskId
    const publishedAt =
      Math.max(Date.now(), lastPublishedAt) + INDEXING_DELAY_MS
    lastPublishedAt = publishedAt
    taskStatuses.set(taskId, 'notPublished')
    setTimeout(() => {
      apply()
      taskStatuses.set(taskId, 'published')
    }, publishedAt - Date.now())

    return taskId
  }

  return {
    indices,
    taskStatuses,
    readIndex,
    readRecords,
    ensureIndex,
    refuseReplicaWrite,
    enqueueTask,
    countSearchRequest: () => {
      searchRequestCount += 1
    },
    readSearchRequestCount: () => {
      return searchRequestCount
    }
  }
}
