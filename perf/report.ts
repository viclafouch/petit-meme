import { appendFile, readdir, readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import {
  type Comparison,
  judgeRuns,
  RUN_SUMMARY_SCHEMA,
  type RunSummary,
  SLOWDOWN_MINIMUM_MS,
  SLOWDOWN_MINIMUM_SHARE,
  type Verdict
} from './verdict.ts'

const RUN_DIRECTORY = 'perf/.run'
const PERCENT = 100
const COLUMN = {
  label: 10,
  endpoint: 24,
  count: 6,
  number: 7,
  range: 14,
  change: 8
}
const DECIMALS = 1
const ERROR_DECIMALS = 2
const PRINTED_PERCENTILES = ['p50', 'p95', 'p99'] as const

const SUMMARY_FILE_SCHEMA = z.object({
  mode: z.string(),
  endpoints: RUN_SUMMARY_SCHEMA
})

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
  summary: RunSummary[string]
) => {
  const run = mode === 'mixed' ? 'together' : 'alone'
  const percentiles = PRINTED_PERCENTILES.map((percentile) => {
    return formatMs(summary[percentile])
  }).join(' ')
  const errors = `${(summary.errorRate * PERCENT).toFixed(ERROR_DECIMALS)}%`

  return `${run.padEnd(COLUMN.label)} ${endpoint.padEnd(COLUMN.endpoint)} ${String(summary.count).padStart(COLUMN.count)} ${percentiles}  ${errors}`
}

const printLabel = (label: string, summaries: Map<string, RunSummary>) => {
  console.log(`\n${label}`)

  for (const [mode, endpoints] of summaries) {
    for (const [endpoint, summary] of Object.entries(endpoints)) {
      if (mode === 'mixed' || endpoint !== 'all') {
        console.log(formatSummaryLine(mode, endpoint, summary))
      }
    }
  }
}

const readMixedRuns = (labels: string[]) => {
  return Promise.all(
    labels.map(async (label) => {
      const summaries = await readSummaries(label)
      const mixedRun = summaries.get('mixed')

      if (!mixedRun) {
        throw new Error(`No mixed run named ${label} in ${RUN_DIRECTORY}`)
      }

      return mixedRun
    })
  )
}

const formatRange = ({ fastest, slowest }: Comparison['before']) => {
  return `${fastest.toFixed(DECIMALS)}–${slowest.toFixed(DECIMALS)}`
}

const formatChange = ({ changeShare }: Comparison) => {
  return `${(changeShare * PERCENT).toFixed(DECIMALS)}%`
}

const listRedReasons = ({ comparisons, slowdowns, errors }: Verdict) => {
  return comparisons.length === 0 && errors.length === 0
    ? 'nothing to compare'
    : [...slowdowns, ...errors].join(', ')
}

const printVerdict = (verdict: Verdict) => {
  console.log(
    `${'endpoint'.padEnd(COLUMN.endpoint)} pct ${'before'.padStart(COLUMN.number)} ${'range'.padStart(COLUMN.range)} ${'after'.padStart(COLUMN.number)} ${'range'.padStart(COLUMN.range)} ${'change'.padStart(COLUMN.change)}`
  )

  for (const row of verdict.comparisons) {
    const mark = row.isSlowdown ? '  ✗ slower' : ''

    console.log(
      `${row.endpoint.padEnd(COLUMN.endpoint)} ${row.percentile} ${formatMs(row.before.median)} ${formatRange(row.before).padStart(COLUMN.range)} ${formatMs(row.after.median)} ${formatRange(row.after).padStart(COLUMN.range)} ${formatChange(row).padStart(COLUMN.change)}${mark}`
    )
  }

  for (const endpoint of verdict.notComparable) {
    console.log(`${endpoint.padEnd(COLUMN.endpoint)} not comparable`)
  }

  if (!verdict.isGreen) {
    console.log(`\nRed: ${listRedReasons(verdict)}`)
  }
}

const toMarkdownSummary = (verdict: Verdict) => {
  const title = verdict.isGreen
    ? '### ⚡ Hot endpoints · ✅ No slowdown'
    : `### ⚡ Hot endpoints · ❌ ${listRedReasons(verdict)}`
  const rows = verdict.comparisons.map((row) => {
    const mark = row.isSlowdown ? ' ❌' : ''

    return `| \`${row.endpoint}\` | ${row.percentile} | ${row.before.median.toFixed(DECIMALS)} | ${formatRange(row.before)} | ${row.after.median.toFixed(DECIMALS)} | ${formatRange(row.after)} | ${formatChange(row)}${mark} |`
  })
  const notComparableRows = verdict.notComparable.map((endpoint) => {
    return `| \`${endpoint}\` | | | | | | not comparable |`
  })

  return [
    title,
    '',
    `Milliseconds, all endpoints together at production's mix: the median run, then the fastest and the slowest. An endpoint is slower when every run after is slower than every run before, by more than ${SLOWDOWN_MINIMUM_SHARE * PERCENT}% and ${SLOWDOWN_MINIMUM_MS} ms. An endpoint that fails, or that one build does not serve, is not comparable.`,
    '',
    '| Endpoint | | Before | Range | After | Range | Change |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...rows,
    ...notComparableRows,
    ''
  ].join('\n')
}

type CompareRunsParams = {
  beforeLabels: string[]
  afterLabels: string[]
  summaryPath: string | undefined
}

const compare = async ({
  beforeLabels,
  afterLabels,
  summaryPath
}: CompareRunsParams) => {
  const [before, after] = await Promise.all([
    readMixedRuns(beforeLabels),
    readMixedRuns(afterLabels)
  ])
  const verdict = judgeRuns({ before, after })

  printVerdict(verdict)

  if (summaryPath) {
    await appendFile(summaryPath, toMarkdownSummary(verdict))
  }

  return verdict.isGreen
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
    beforeLabels: positionals.slice(0, half),
    afterLabels: positionals.slice(half),
    summaryPath: options.summary
  })
  process.exit(isOk ? 0 : 1)
}

const summariesByLabel = await Promise.all(positionals.map(readSummaries))

for (const [index, label] of positionals.entries()) {
  printLabel(label, summariesByLabel[index] ?? new Map<string, RunSummary>())
}
