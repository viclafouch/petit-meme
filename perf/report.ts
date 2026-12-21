import { appendFile, readdir, readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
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

  return {
    endpoint,
    percentile,
    base,
    noise,
    head,
    change: `${(((head - base) / base) * PERCENT).toFixed(DECIMALS)}%`,
    isRegression: head - base > Math.max(noise, base * MINIMUM_REGRESSION_SHARE)
  }
}

type Comparison = ReturnType<typeof compareEndpoint>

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

const printComparisons = (comparisons: readonly Comparison[]) => {
  console.log(
    `${'endpoint'.padEnd(COLUMN.endpoint)} pct ${'base'.padStart(COLUMN.number)} ${'noise'.padStart(COLUMN.number)} ${'head'.padStart(COLUMN.number)} ${'change'.padStart(COLUMN.change)}`
  )

  for (const row of comparisons) {
    const verdict = row.isRegression ? '  ✗ regression' : ''

    console.log(
      `${row.endpoint.padEnd(COLUMN.endpoint)} ${row.percentile} ${formatMs(row.base)} ${formatMs(row.noise)} ${formatMs(row.head)} ${row.change.padStart(COLUMN.change)}${verdict}`
    )
  }
}

const toMarkdownMs = (value: number) => {
  return value.toFixed(DECIMALS)
}

type MarkdownSummaryParams = {
  comparisons: readonly Comparison[]
  regressions: readonly string[]
}

const toMarkdownSummary = ({
  comparisons,
  regressions
}: MarkdownSummaryParams) => {
  const title =
    regressions.length === 0
      ? '### ⚡ Hot endpoints · ✅ No regression'
      : `### ⚡ Hot endpoints · ❌ ${regressions.join(', ')}`
  const rows = comparisons.map((row) => {
    const verdict = row.isRegression ? '❌' : ''

    return `| \`${row.endpoint}\` | ${row.percentile} | ${toMarkdownMs(row.base)} | ${toMarkdownMs(row.noise)} | ${toMarkdownMs(row.head)} | ${row.change} ${verdict} |`
  })

  return [
    title,
    '',
    "Milliseconds, all endpoints together at production's mix, mean of the runs before and after. A regression rises past the spread of the runs before and past 5%.",
    '',
    '| Endpoint | | Before | Noise | After | Change |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
    ...rows,
    ''
  ].join('\n')
}

type CompareRunsParams = {
  baseLabels: string[]
  headLabels: string[]
  summaryPath: string | undefined
}

const compare = async ({
  baseLabels,
  headLabels,
  summaryPath
}: CompareRunsParams) => {
  const [bases, heads] = await Promise.all([
    readMixedRuns(baseLabels),
    readMixedRuns(headLabels)
  ])
  const endpoints = Object.keys(bases[0] ?? {})
  const comparisons = endpoints.flatMap((endpoint) => {
    return GATED_PERCENTILES.map((percentile) => {
      return compareEndpoint({ bases, heads, endpoint, percentile })
    })
  })
  const regressions = [
    ...comparisons.flatMap((row) => {
      return row.isRegression ? [`${row.endpoint} ${row.percentile}`] : []
    }),
    ...endpoints.flatMap((endpoint) => {
      return listErrors(heads, endpoint)
    })
  ]

  printComparisons(comparisons)

  if (regressions.length > 0) {
    console.log(`\nRegressions: ${regressions.join(', ')}`)
  }

  if (summaryPath) {
    await appendFile(
      summaryPath,
      toMarkdownSummary({ comparisons, regressions })
    )
  }

  return regressions.length === 0
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    compare: { type: 'boolean', default: false },
    summary: { type: 'string' }
  }
})

if (options.compare) {
  const half = positionals.length / 2
  const isOk = await compare({
    baseLabels: positionals.slice(0, half),
    headLabels: positionals.slice(half),
    summaryPath: options.summary
  })
  process.exit(isOk ? 0 : 1)
}

const summariesByLabel = await Promise.all(positionals.map(readSummaries))

for (const [index, label] of positionals.entries()) {
  printLabel(label, summariesByLabel[index] ?? new Map<string, Summary>())
}
