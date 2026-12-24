import type { BundleReport, JsSize } from './bundle-size.ts'

export const UNCHANGED_DELTA_BYTES = 100
export const EVERY_ROUTE_SCOPE = 'every route'
const RENAME_TOLERANCE = 0.02

export type BaseReport = {
  report: BundleReport
  label: string
  runId: string | undefined
}

export type ChunkChange = {
  chunk: string
  deltaBytes: number
  loadedBy: string[]
  isRegression: boolean
  renamedFrom?: string
}

const addChunkSizes = (sizeA: JsSize, sizeB: JsSize): JsSize => {
  const chunks = { ...sizeA.chunks }

  for (const [chunk, bytes] of Object.entries(sizeB.chunks)) {
    chunks[chunk] = (chunks[chunk] ?? 0) + bytes
  }

  return { bytes: sizeA.bytes + sizeB.bytes, chunks }
}

export const findStartupSize = (report: BundleReport, routeName: string) => {
  const routeSize = report.routes[routeName]

  return routeSize === undefined
    ? undefined
    : addChunkSizes(report.shell, routeSize)
}

const matchIsSameScope = (changeA: ChunkChange, changeB: ChunkChange) => {
  return changeA.loadedBy.join('\n') === changeB.loadedBy.join('\n')
}

const matchIsRenameOf = (grown: ChunkChange, shrunk: ChunkChange) => {
  return (
    shrunk.deltaBytes < 0 &&
    matchIsSameScope(grown, shrunk) &&
    Math.abs(grown.deltaBytes + shrunk.deltaBytes) <=
      Math.max(UNCHANGED_DELTA_BYTES, grown.deltaBytes * RENAME_TOLERANCE)
  )
}

const pairRenamedChunks = (changes: readonly ChunkChange[]) => {
  const renamedSources = new Set<ChunkChange>()
  const sourceByGrown = new Map<ChunkChange, ChunkChange>()

  for (const grown of changes) {
    if (grown.deltaBytes <= 0 || grown.isRegression) {
      continue
    }

    const source = changes.find((shrunk) => {
      return !renamedSources.has(shrunk) && matchIsRenameOf(grown, shrunk)
    })

    if (source !== undefined) {
      renamedSources.add(source)
      sourceByGrown.set(grown, source)
    }
  }

  return changes.flatMap((change): ChunkChange[] => {
    if (renamedSources.has(change)) {
      return []
    }

    const source = sourceByGrown.get(change)

    return source === undefined
      ? [change]
      : [
          {
            ...change,
            renamedFrom: source.chunk,
            deltaBytes: change.deltaBytes + source.deltaBytes
          }
        ]
  })
}

const listRouteChunkChanges = (
  report: BundleReport,
  base: BaseReport,
  routeName: string
): ChunkChange[] => {
  const afterSize = findStartupSize(report, routeName)

  if (afterSize === undefined) {
    return []
  }

  const beforeSize = findStartupSize(base.report, routeName)
  const beforeChunks: JsSize['chunks'] = beforeSize?.chunks ?? {}
  const isRouteHeavier =
    afterSize.bytes - (beforeSize?.bytes ?? 0) >= UNCHANGED_DELTA_BYTES
  const chunkNames = new Set([
    ...Object.keys(beforeChunks),
    ...Object.keys(afterSize.chunks)
  ])

  return [...chunkNames].flatMap((chunk) => {
    const deltaBytes =
      (afterSize.chunks[chunk] ?? 0) - (beforeChunks[chunk] ?? 0)

    return Math.abs(deltaBytes) < UNCHANGED_DELTA_BYTES
      ? []
      : [
          {
            chunk,
            deltaBytes,
            loadedBy: [routeName],
            isRegression: deltaBytes > 0 && isRouteHeavier
          }
        ]
  })
}

const mergeChunkChanges = (
  known: ChunkChange,
  change: ChunkChange
): ChunkChange => {
  return {
    chunk: known.chunk,
    deltaBytes:
      Math.abs(change.deltaBytes) > Math.abs(known.deltaBytes)
        ? change.deltaBytes
        : known.deltaBytes,
    loadedBy: [...known.loadedBy, ...change.loadedBy],
    isRegression: known.isRegression || change.isRegression
  }
}

export const listChunkChanges = (
  report: BundleReport,
  base: BaseReport
): ChunkChange[] => {
  const changeByChunk = new Map<string, ChunkChange>()
  const routeNames = Object.keys(report.routes)

  for (const routeName of routeNames) {
    for (const change of listRouteChunkChanges(report, base, routeName)) {
      const known = changeByChunk.get(change.chunk)

      changeByChunk.set(
        change.chunk,
        known === undefined ? change : mergeChunkChanges(known, change)
      )
    }
  }

  const changes = [...changeByChunk.values()].map((change) => {
    return change.loadedBy.length === routeNames.length
      ? { ...change, loadedBy: [EVERY_ROUTE_SCOPE] }
      : change
  })

  return pairRenamedChunks(
    changes.toSorted((changeA, changeB) => {
      return Math.abs(changeB.deltaBytes) - Math.abs(changeA.deltaBytes)
    })
  )
}
