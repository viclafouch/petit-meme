import { z } from 'zod'

export const SLOWDOWN_MINIMUM_SHARE = 0.1
export const SLOWDOWN_MINIMUM_MS = 3
const PERCENT = 100
const ERROR_DECIMALS = 2
const EVERY_ENDPOINT = 'all'
const JUDGED_PERCENTILES = ['p50', 'p95'] as const

export const RUN_SUMMARY_SCHEMA = z.record(
  z.string(),
  z.object({
    count: z.number(),
    p50: z.number().optional(),
    p95: z.number().optional(),
    p99: z.number().optional(),
    max: z.number().optional(),
    errorRate: z.number()
  })
)

export type RunSummary = z.infer<typeof RUN_SUMMARY_SCHEMA>

type Runs = {
  before: readonly RunSummary[]
  after: readonly RunSummary[]
}

const readMedian = (values: readonly number[]) => {
  const sorted = values.toSorted((first, second) => {
    return first - second
  })
  const middle = Math.floor(sorted.length / 2)
  const upper = sorted[middle] ?? 0

  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + upper) / 2
    : upper
}

const describeSide = (values: readonly number[]) => {
  return {
    median: readMedian(values),
    fastest: Math.min(...values),
    slowest: Math.max(...values)
  }
}

type CompareParams = {
  runs: Runs
  endpoint: string
  percentile: (typeof JUDGED_PERCENTILES)[number]
}

const compareEndpoint = ({ runs, endpoint, percentile }: CompareParams) => {
  const readSide = (side: readonly RunSummary[]) => {
    return describeSide(
      side.map((run) => {
        return run[endpoint]?.[percentile] ?? 0
      })
    )
  }
  const before = readSide(runs.before)
  const after = readSide(runs.after)
  const rise = after.median - before.median

  return {
    endpoint,
    percentile,
    before,
    after,
    changeShare: rise / before.median,
    isSlowdown:
      after.fastest > before.slowest &&
      rise > before.median * SLOWDOWN_MINIMUM_SHARE &&
      rise > SLOWDOWN_MINIMUM_MS
  }
}

export type Comparison = ReturnType<typeof compareEndpoint>

const readErrorRate = (side: readonly RunSummary[], endpoint: string) => {
  return Math.max(
    ...side.map((run) => {
      return run[endpoint]?.errorRate ?? 0
    })
  )
}

const listErrors = (runs: Runs, endpoint: string) => {
  return (['before', 'after'] as const).flatMap((side) => {
    const errorRate = readErrorRate(runs[side], endpoint)

    return errorRate > 0
      ? [
          `${endpoint} errors ${(errorRate * PERCENT).toFixed(ERROR_DECIMALS)}% ${side}`
        ]
      : []
  })
}

const matchIsServedByEveryRun = (
  runs: readonly RunSummary[],
  endpoint: string
) => {
  return runs.every((run) => {
    return (run[endpoint]?.count ?? 0) > 0
  })
}

export const judgeRuns = (runs: Runs) => {
  const allRuns = [...runs.before, ...runs.after]
  const endpoints = [...new Set(allRuns.flatMap(Object.keys))].filter(
    (endpoint) => {
      return endpoint !== EVERY_ENDPOINT
    }
  )
  const errors = endpoints.flatMap((endpoint) => {
    return listErrors(runs, endpoint)
  })
  const unequalEndpoints = endpoints.filter((endpoint) => {
    return (
      !matchIsServedByEveryRun(allRuns, endpoint) ||
      readErrorRate(allRuns, endpoint) > 0
    )
  })
  const notComparable =
    unequalEndpoints.length > 0
      ? [...unequalEndpoints, EVERY_ENDPOINT]
      : unequalEndpoints
  const comparisons = [...endpoints, EVERY_ENDPOINT]
    .filter((endpoint) => {
      return !notComparable.includes(endpoint)
    })
    .flatMap((endpoint) => {
      return JUDGED_PERCENTILES.map((percentile) => {
        return compareEndpoint({ runs, endpoint, percentile })
      })
    })
  const slowdowns = comparisons.flatMap((row) => {
    return row.isSlowdown ? [`${row.endpoint} ${row.percentile}`] : []
  })

  return {
    comparisons,
    slowdowns,
    errors,
    notComparable,
    isGreen:
      comparisons.length > 0 && slowdowns.length === 0 && errors.length === 0
  }
}

export type Verdict = ReturnType<typeof judgeRuns>
