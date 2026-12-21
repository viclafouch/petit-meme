import { readdir, readFile } from 'node:fs/promises'
import { z } from 'zod'

const RUN_DIRECTORY = 'perf/.run'
const MINIMUM_REGRESSION_SHARE = 0.05
const PERCENT = 100
const COLUMN = { label: 10, endpoint: 24, count: 6, number: 7, change: 8 }
const DECIMALS = 1
const ERROR_DECIMALS = 2
const PRINTED_PERCENTILES = ['p50', 'p95', 'p99'] as const
const GATED_PERCENTILES = ['p95', 'p99'] as const

const ENDPOINT_SUMMARY_SCHEMA = z.object({
  count: z.number(),
  p50: z.number().optional(),
  p95: z.number().optional(),
  p99: z.number().optional(),
  max: z.number().optional(),
  errorRate: z.number()
})

const SUMMARY_FILE_SCHEMA = z.object({
  mode: z.string(),
  endpoints: z.record(z.string(), ENDPOINT_SUMMARY_SCHEMA)
})

type Summary = z.infer<typeof SUMMARY_FILE_SCHEMA>['endpoints']

const readSummaries = async (label: string) => {
  const ownFile = new RegExp(`^summary-${label}-([a-zA-Z]+)\\.json$`, 'u')
  const allFiles = await readdir(RUN_DIRECTORY)
  const files = allFiles.filter((file) => {
    return ownFile.test(file)
  })
  const summaries = await Promise.all(
    files.map(async (file) => {
      const { mode, endpoints } = SUMMARY_FILE_SCHEMA.parse(
        JSON.parse(await readFile(`${RUN_DIRECTORY}/${file}`, 'utf8'))
      )

      return [mode, endpoints] as const
    })
  )

  return new Map(summaries)
}

const formatMs = (value: number | undefined) => {
  return value === undefined
    ? '—'
    : value.toFixed(DECIMALS).padStart(COLUMN.number)
}

const formatSummaryLine = (
  mode: string,
  endpoint: string,
  summary: Summary[string]
) => {
  const run = mode === 'mixed' ? 'together' : 'alone'
  const percentiles = PRINTED_PERCENTILES.map((percentile) => {
    return formatMs(summary[percentile])
  }).join(' ')
  const errors = `${(summary.errorRate * PERCENT).toFixed(ERROR_DECIMALS)}%`

  return `${run.padEnd(COLUMN.label)} ${endpoint.padEnd(COLUMN.endpoint)} ${String(summary.count).padStart(COLUMN.count)} ${percentiles}  ${errors}`
}

const printLabel = (label: string, summaries: Map<string, Summary>) => {
  console.log(`\n${label}`)

  for (const [mode, endpoints] of summaries) {
    for (const [endpoint, summary] of Object.entries(endpoints)) {
      if (mode === 'mixed' || endpoint !== 'all') {
        console.log(formatSummaryLine(mode, endpoint, summary))
      }
    }
  }
}

const mean = (values: number[]) => {
  return (
    values.reduce((sum, value) => {
      return sum + value
    }, 0) / values.length
  )
}

type CompareParams = {
  bases: Summary[]
  heads: Summary[]
  endpoint: string
  percentile: (typeof GATED_PERCENTILES)[number]
}

const compareEndpoint = ({
  bases,
  heads,
  endpoint,
  percentile
}: CompareParams) => {
  const baseValues = bases.map((run) => {
    return run[endpoint]?.[percentile] ?? 0
  })
  const base = mean(baseValues)
  const head = mean(
    heads.map((run) => {
      return run[endpoint]?.[percentile] ?? 0
    })
  )
  const noise = Math.max(...baseValues) - Math.min(...baseValues)
  const isRegression =
    head - base > Math.max(noise, base * MINIMUM_REGRESSION_SHARE)
  const change = `${(((head - base) / base) * PERCENT).toFixed(DECIMALS)}%`
  const verdict = isRegression ? '  ✗ regression' : ''

  console.log(
    `${endpoint.padEnd(COLUMN.endpoint)} ${percentile} ${formatMs(base)} ${formatMs(noise)} ${formatMs(head)} ${change.padStart(COLUMN.change)}${verdict}`
  )

  return isRegression ? [`${endpoint} ${percentile}`] : []
}

const readMixedRuns = (labels: string[]) => {
  return Promise.all(
    labels.map(async (label) => {
      const summaries = await readSummaries(label)

      return summaries.get('mixed') ?? {}
    })
  )
}

const listErrors = (heads: Summary[], endpoint: string) => {
  const headErrors = mean(
    heads.map((run) => {
      return run[endpoint]?.errorRate ?? 0
    })
  )

  return headErrors > 0
    ? [`${endpoint} errors ${(headErrors * PERCENT).toFixed(ERROR_DECIMALS)}%`]
    : []
}

const compare = async (baseLabels: string[], headLabels: string[]) => {
  const [bases, heads] = await Promise.all([
    readMixedRuns(baseLabels),
    readMixedRuns(headLabels)
  ])

  console.log(
    `${'endpoint'.padEnd(COLUMN.endpoint)} pct ${'base'.padStart(COLUMN.number)} ${'noise'.padStart(COLUMN.number)} ${'head'.padStart(COLUMN.number)} ${'change'.padStart(COLUMN.change)}`
  )

  const regressions = Object.keys(bases[0] ?? {}).flatMap((endpoint) => {
    return [
      ...GATED_PERCENTILES.flatMap((percentile) => {
        return compareEndpoint({ bases, heads, endpoint, percentile })
      }),
      ...listErrors(heads, endpoint)
    ]
  })

  if (regressions.length > 0) {
    console.log(`\nRegressions: ${regressions.join(', ')}`)
  }

  return regressions.length === 0
}

const [first, ...rest] = process.argv.slice(2)

if (first === '--compare') {
  const half = rest.length / 2
  const isOk = await compare(rest.slice(0, half), rest.slice(half))
  process.exit(isOk ? 0 : 1)
}

const labels = first === undefined ? [] : [first, ...rest]
const summariesByLabel = await Promise.all(labels.map(readSummaries))

for (const [index, label] of labels.entries()) {
  printLabel(label, summariesByLabel[index] ?? new Map<string, Summary>())
}
