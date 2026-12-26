import {
  type BaseReport,
  type ChunkChange,
  EVERY_ROUTE_SCOPE,
  findStartupSize,
  UNCHANGED_DELTA_BYTES
} from './bundle-size-chunk-changes.ts'
import { NOTABLE_DELTA_BYTES } from './bundle-size-verdict.ts'
import {
  type BudgetLine,
  formatKb,
  KB_UNIT,
  matchIsLineFailing,
  type RaisedBudget,
  toBudgetBytes
} from './bundle-size.ts'

const MARKER_GAP = '\u00A0'
const VISIBLE_CHUNK_CHANGES = 10
const VISIBLE_LIST_ITEMS = 3

export const formatSignedKb = (deltaBytes: number) => {
  return `${deltaBytes > 0 ? '+' : '−'}${formatKb(Math.abs(deltaBytes))}`
}

const formatDelta = (afterBytes: number, beforeBytes: number | undefined) => {
  if (beforeBytes === undefined) {
    return '🆕'
  }

  const deltaBytes = afterBytes - beforeBytes

  if (Math.abs(deltaBytes) < UNCHANGED_DELTA_BYTES) {
    return '·'
  }

  if (Math.abs(deltaBytes) < NOTABLE_DELTA_BYTES) {
    return `⚪${MARKER_GAP}${formatSignedKb(deltaBytes)}`
  }

  return `${deltaBytes > 0 ? '🔴' : '🟢'}${MARKER_GAP}${formatSignedKb(deltaBytes)}`
}

export const formatName = ({
  name,
  isShell
}: Pick<BudgetLine, 'name' | 'isShell'>) => {
  return isShell ? '**Shell** (every route)' : `\`${name}\``
}

export const findRaisedJsBudget = (
  raisedBudgets: readonly RaisedBudget[],
  line: BudgetLine
) => {
  return raisedBudgets.find((raisedBudget) => {
    return line.isShell
      ? raisedBudget.kind === 'shellJs'
      : raisedBudget.kind === 'routeJs' && raisedBudget.name === line.name
  })
}

const formatBudget = (
  line: BudgetLine,
  raisedBudget: RaisedBudget | undefined
) => {
  if (line.budgetKb === undefined) {
    return line.isShell ? '—' : '**no budget**'
  }

  const marginBytes = toBudgetBytes(line.budgetKb) - line.size.bytes
  const budget =
    raisedBudget === undefined
      ? `${line.budgetKb}${KB_UNIT}`
      : `🔴${MARKER_GAP}${line.budgetKb}${KB_UNIT}, was ${raisedBudget.beforeKb}${KB_UNIT}`

  return marginBytes < 0
    ? `${budget} · **${formatKb(-marginBytes)} over**`
    : `${budget} · ${formatKb(marginBytes)} left`
}

const formatStatus = (line: BudgetLine) => {
  if (!matchIsLineFailing(line)) {
    return '✅'
  }

  return line.budgetKb === undefined ? '🆕' : '❌'
}

export type LineTableParams = {
  lines: readonly BudgetLine[]
  base: BaseReport | undefined
  raisedBudgets: readonly RaisedBudget[]
  shellBytes: number
}

export const formatLineTable = ({
  lines,
  base,
  raisedBudgets,
  shellBytes
}: LineTableParams) => {
  return [
    '| | Route | Route JS | Budget | Startup JS | vs main |',
    '| :-: | --- | --: | --- | --: | --: |',
    ...lines.map((line) => {
      const startupBytes = shellBytes + line.size.bytes
      const cells = [
        formatStatus(line),
        formatName(line),
        formatKb(line.size.bytes),
        formatBudget(line, findRaisedJsBudget(raisedBudgets, line)),
        line.isShell ? '—' : formatKb(startupBytes),
        base === undefined || line.isShell
          ? '—'
          : formatDelta(
              startupBytes,
              findStartupSize(base.report, line.name)?.bytes
            )
      ]

      return `| ${cells.join(' | ')} |`
    })
  ]
}

export const formatTruncatedList = (items: readonly string[]) => {
  const visibleItems = items.slice(0, VISIBLE_LIST_ITEMS)
  const hiddenCount = items.length - visibleItems.length

  return hiddenCount > 0
    ? `${visibleItems.join(', ')} and ${hiddenCount} more`
    : visibleItems.join(', ')
}

const formatLoadedBy = (loadedBy: readonly string[]) => {
  return formatTruncatedList(
    loadedBy.map((scope) => {
      return scope === EVERY_ROUTE_SCOPE ? scope : `\`${scope}\``
    })
  )
}

const formatChunkDelta = (change: ChunkChange) => {
  if (
    change.renamedFrom !== undefined &&
    Math.abs(change.deltaBytes) < UNCHANGED_DELTA_BYTES
  ) {
    return `⚪${MARKER_GAP}renamed`
  }

  return change.deltaBytes > 0 && !change.isRegression
    ? `⚪${MARKER_GAP}${formatSignedKb(change.deltaBytes)}`
    : formatDelta(change.deltaBytes, 0)
}

const formatChunkName = (change: ChunkChange) => {
  return change.renamedFrom === undefined
    ? `\`${change.chunk}\``
    : `\`${change.renamedFrom}\` → \`${change.chunk}\``
}

export const formatChunkTable = (changes: readonly ChunkChange[]) => {
  return [
    '| Chunk | vs main | Loaded by |',
    '| --- | --: | --- |',
    ...changes.slice(0, VISIBLE_CHUNK_CHANGES).map((change) => {
      return `| ${formatChunkName(change)} | ${formatChunkDelta(change)} | ${formatLoadedBy(change.loadedBy)} |`
    })
  ]
}
