import type { PathParams } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { z } from 'zod'
import type {
  BatchResponse,
  BatchWriteParams,
  DeletedAtResponse,
  GetTaskResponse,
  OperationIndexParams,
  SaveObjectResponse,
  UpdatedAtResponse
} from '@algolia/client-search'
import { HTTP_STATUS } from '~/constants/http'
import {
  answerAlgoliaCall,
  answerError,
  authorize,
  readBody,
  refuse,
  refuseUnimplemented
} from './api'
import type { AlgoliaIndex, AlgoliaRecord } from './settings'
import type { AlgoliaStore } from './store'

const RECORD_SCHEMA = z.record(z.string(), z.unknown())

const BATCH_SCHEMA = z.strictObject({
  requests: z.array(
    z.strictObject({
      action: z.enum(['addObject', 'updateObject', 'deleteObject']),
      body: RECORD_SCHEMA
    })
  )
}) satisfies z.ZodType<BatchWriteParams>

const OPERATION_SCHEMA = z.strictObject({
  operation: z.enum(['copy', 'move']),
  destination: z.string().min(1),
  scope: z.array(z.enum(['settings', 'synonyms', 'rules'])).optional()
}) satisfies z.ZodType<OperationIndexParams>

type RecordWriteParams = z.output<typeof BATCH_SCHEMA>['requests'][number]

type RecordWrite = {
  objectID: string
  apply: (index: AlgoliaIndex) => void
}

const toRecordWrite = ({ action, body }: RecordWriteParams): RecordWrite => {
  const objectID =
    typeof body.objectID === 'string' && body.objectID !== ''
      ? body.objectID
      : null

  if (action === 'addObject') {
    const id = objectID ?? crypto.randomUUID()
    const record: AlgoliaRecord = { ...body, objectID: id }

    return {
      objectID: id,
      apply: (index) => {
        index.records.set(id, record)
      }
    }
  }

  if (objectID === null) {
    return refuse(`${action} needs an objectID`)
  }

  return {
    objectID,
    apply: (index) => {
      if (action === 'deleteObject') {
        index.records.delete(objectID)
      } else {
        index.records.set(objectID, { ...body, objectID })
      }
    }
  }
}

const readIndexName = (params: PathParams) => {
  return decodeURIComponent(String(params.indexName))
}

const toNow = () => {
  return new Date().toISOString()
}

type OperationParams = {
  store: AlgoliaStore
  sourceName: string
  operation: z.output<typeof OPERATION_SCHEMA>
}

const prepareCopy = ({ store, sourceName, operation }: OperationParams) => {
  const { destination, scope } = operation

  if (store.indices.get(destination)?.replicas.length) {
    refuse(`Cannot copy to ${destination}: it has replicas`)
  }

  return () => {
    const source = store.indices.get(sourceName)
    const target = store.ensureIndex(destination)

    if (scope === undefined || scope.includes('settings')) {
      target.settings = structuredClone(source?.settings ?? {})
    }

    if (scope === undefined) {
      target.records = new Map(
        (source ? store.readRecords(source) : []).map((record) => {
          return [record.objectID, structuredClone(record)]
        })
      )
    }
  }
}

const prepareMove = ({ store, sourceName, operation }: OperationParams) => {
  const { destination } = operation
  const source = store.indices.get(sourceName)

  if (source?.primary !== undefined || source?.replicas.length) {
    refuseUnimplemented(`moving ${sourceName}, a replica or a primary`)
  }

  if (store.indices.get(destination)?.primary !== undefined) {
    refuse(`Cannot move onto ${destination}: it is a replica`)
  }

  return () => {
    const moved = store.indices.get(sourceName)

    if (moved === undefined) {
      return
    }

    store.indices.delete(sourceName)
    store.indices.set(destination, {
      records: moved.records,
      settings: moved.settings,
      replicas: store.indices.get(destination)?.replicas ?? []
    })
  }
}

const buildRecordHandlers = (store: AlgoliaStore) => {
  return [
    http.post('/1/indexes/:indexName/batch', ({ request, params }) => {
      return answerAlgoliaCall(async () => {
        authorize(request, 'write')
        const indexName = readIndexName(params)
        store.refuseReplicaWrite(indexName)
        const { requests } = await readBody(request, BATCH_SCHEMA)
        const writes = requests.map(toRecordWrite)
        const taskID = store.enqueueTask(() => {
          const index = store.ensureIndex(indexName)

          for (const { apply } of writes) {
            apply(index)
          }
        })

        return HttpResponse.json({
          taskID,
          objectIDs: writes.map(({ objectID }) => {
            return objectID
          })
        } satisfies BatchResponse)
      })
    }),
    http.post('/1/indexes/:indexName', ({ request, params }) => {
      return answerAlgoliaCall(async () => {
        authorize(request, 'write')
        const indexName = readIndexName(params)
        store.refuseReplicaWrite(indexName)
        const { objectID, apply } = toRecordWrite({
          action: 'addObject',
          body: await readBody(request, RECORD_SCHEMA)
        })
        const taskID = store.enqueueTask(() => {
          apply(store.ensureIndex(indexName))
        })

        return HttpResponse.json({
          createdAt: toNow(),
          taskID,
          objectID
        } satisfies SaveObjectResponse)
      })
    }),
    http.delete('/1/indexes/:indexName/:objectID', ({ request, params }) => {
      return answerAlgoliaCall(() => {
        authorize(request, 'write')
        const indexName = readIndexName(params)
        store.refuseReplicaWrite(indexName)
        const objectID = decodeURIComponent(String(params.objectID))
        const taskID = store.enqueueTask(() => {
          store.indices.get(indexName)?.records.delete(objectID)
        })

        return HttpResponse.json({
          taskID,
          deletedAt: toNow()
        } satisfies DeletedAtResponse)
      })
    })
  ]
}

const buildIndexHandlers = (store: AlgoliaStore) => {
  return [
    http.post('/1/indexes/:indexName/operation', ({ request, params }) => {
      return answerAlgoliaCall(async () => {
        authorize(request, 'write')
        const operationParams = {
          store,
          sourceName: readIndexName(params),
          operation: await readBody(request, OPERATION_SCHEMA)
        }
        const apply =
          operationParams.operation.operation === 'copy'
            ? prepareCopy(operationParams)
            : prepareMove(operationParams)

        return HttpResponse.json({
          taskID: store.enqueueTask(apply),
          updatedAt: toNow()
        } satisfies UpdatedAtResponse)
      })
    }),
    http.get('/1/indexes/:indexName/task/:taskID', ({ request, params }) => {
      return answerAlgoliaCall(() => {
        authorize(request, 'write')
        const status = store.taskStatuses.get(Number(params.taskID))

        if (status === undefined) {
          return answerError(HTTP_STATUS.NOT_FOUND, 'Task does not exist')
        }

        return HttpResponse.json({ status } satisfies GetTaskResponse)
      })
    }),
    http.delete('/1/indexes/:indexName', ({ request, params }) => {
      return answerAlgoliaCall(() => {
        authorize(request, 'write')
        const indexName = readIndexName(params)
        const index = store.indices.get(indexName)

        if (index?.primary !== undefined || index?.replicas.length) {
          return refuseUnimplemented(
            `deleting ${indexName}, a replica or a primary`
          )
        }

        const taskID = store.enqueueTask(() => {
          store.indices.delete(indexName)
        })

        return HttpResponse.json({
          taskID,
          deletedAt: toNow()
        } satisfies DeletedAtResponse)
      })
    })
  ]
}

export const buildIndexingHandlers = (store: AlgoliaStore) => {
  return [...buildRecordHandlers(store), ...buildIndexHandlers(store)]
}
