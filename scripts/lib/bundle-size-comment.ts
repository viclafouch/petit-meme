import { formatAgentBrief, UPDATE_COMMAND } from './bundle-size-agent-brief.ts'
import {
  type BaseReport,
  listChunkChanges
} from './bundle-size-chunk-changes.ts'
import {
  findRaisedJsBudget,
  formatChunkTable,
  formatLineTable,
  formatName,
  formatSignedKb,
  formatTruncatedList,
  type LineTableParams
} from './bundle-size-tables.ts'
import {
  listRouteChanges,
  NOTABLE_DELTA_BYTES,
  toVerdict,
  type Verdict
} from './bundle-size-verdict.ts'
import {
  type BudgetedReport,
  type BudgetLine,
  type BudgetViolation,
  type BundleBudget,
  checkBudget,
  formatKb,
  KB_UNIT,
  listLooseBudgetLines,
  listRaisedBudgets,
  matchIsLineFailing,
  type RaisedBudget,
  toBudgetBytes,
  toBudgetLines
} from './bundle-size.ts'

const COMMENT_MARKER = '<!-- bundle-size-report -->'
const FAR_FROM_GOAL_RATIO = 2
const VISIBLE_GOAL_SQUARES = 10

type GoalRow = {
  label: string
  bytes: number
  goalKb: number
}

type FormatCommentParams = BudgetedReport & {
  baseBudget: BundleBudget | undefined
  base: BaseReport | undefined
  runUrl: string | undefined
}

const RAISED_BUDGET_LABEL_BY_KIND = {
  shellJs: 'JS budget',
  routeJs: 'route JS budget',
  firstViewCss: 'first-view CSS budget'
} as const satisfies Record<RaisedBudget['kind'], string>

const formatViolation = (violation: BudgetViolation) => {
  switch (violation.kind) {
    case 'over':
      return `**\`${violation.name}\`** ships **${formatKb(violation.bytes)}**, ${formatKb(violation.bytes - toBudgetBytes(violation.budgetKb))} over its ${violation.budgetKb}${KB_UNIT} budget.`
    case 'missing':
      return `**\`${violation.name}\`** is a new route with no budget yet (${formatKb(violation.bytes)}).`
    case 'stale':
      return `**\`${violation.name}\`** keeps a ${violation.budgetKb}${KB_UNIT} budget but no longer exists.`
    default:
      return violation satisfies never
  }
}

const formatRaisedBudget = (raisedBudget: RaisedBudget) => {
  const name =
    raisedBudget.kind === 'shellJs'
      ? '**Shell**'
      : `**\`${raisedBudget.name}\`**`

  return `🔴 ${name} raises its ${RAISED_BUDGET_LABEL_BY_KIND[raisedBudget.kind]} from ${raisedBudget.beforeKb}${KB_UNIT} to ${raisedBudget.afterKb}${KB_UNIT}.`
}

const toAlert = (kind: string, lines: readonly string[]) => {
  return [
    `> [!${kind}]`,
    ...lines.map((line) => {
      return line === '' ? '>' : `> ${line}`
    }),
    ''
  ]
}

const HEADLINE_BY_VERDICT = {
  fail: '❌ Over budget',
  raised: '🔴 Budget raised',
  grow: '⚠️ Heavier, within budget',
  tighten: '✅ Lighter',
  pass: '✅ No heavier'
} as const satisfies Record<Verdict, string>

const WITHIN_BUDGET_HEADLINE = '✅ Within budget'

const formatHighlightedLines = (params: LineTableParams) => {
  if (params.lines.length > 0) {
    return [...formatLineTable(params), '']
  }

  return params.base === undefined ? [] : ['No route changed against main.', '']
}

const toGoalRatio = ({ bytes, goalKb }: GoalRow) => {
  return bytes / toBudgetBytes(goalKb)
}

const formatGoalDistance = (row: GoalRow) => {
  const ratio = toGoalRatio(row)
  const squareCount = Math.min(Math.ceil(ratio), VISIBLE_GOAL_SQUARES)
  const squares = `🟩${'🟥'.repeat(Math.max(squareCount - 1, 0))}${Math.ceil(ratio) > VISIBLE_GOAL_SQUARES ? '…' : ''}`

  return `${squares} ${ratio.toFixed(1)}×`
}

const toGoalAlert = (worstRatio: number) => {
  if (worstRatio >= FAR_FROM_GOAL_RATIO) {
    return { kind: 'CAUTION', title: 'Far from the goal.' }
  }

  return worstRatio > 1
    ? { kind: 'WARNING', title: 'Above the goal.' }
    : { kind: 'TIP', title: 'Within the goal.' }
}

const formatGoal = ({ report, budget }: BudgetedReport) => {
  const heaviestRoute = Object.entries(report.routes)
    .toSorted(([, sizeA], [, sizeB]) => {
      return sizeB.bytes - sizeA.bytes
    })
    .at(0)

  if (heaviestRoute === undefined) {
    return []
  }

  const [heaviestName, heaviestSize] = heaviestRoute
  const rows: GoalRow[] = [
    {
      label: `Startup JS of \`${heaviestName}\`, the heaviest route`,
      bytes: report.shell.bytes + heaviestSize.bytes,
      goalKb: budget.goal.startupJs
    },
    {
      label: formatName({ name: 'Shell', isShell: true }),
      bytes: report.shell.bytes,
      goalKb: budget.goal.startupJs
    },
    {
      label: `Route JS of \`${heaviestName}\``,
      bytes: heaviestSize.bytes,
      goalKb: budget.goal.routeJs
    }
  ]
  const { kind, title } = toGoalAlert(Math.max(...rows.map(toGoalRatio)))

  return toAlert(kind, [
    `**${title}** 🟩 is the goal, each 🟥 one more goal’s worth.`,
    '',
    '| | Now | Goal | Distance |',
    '| --- | --: | --: | --- |',
    ...rows.map((row) => {
      return `| ${row.label} | ${formatKb(row.bytes)} | ${row.goalKb}${KB_UNIT} | ${formatGoalDistance(row)} |`
    })
  ])
}

type SubtitleParams = Pick<FormatCommentParams, 'base' | 'runUrl'> & {
  routeCount: number
}

const formatSubtitle = ({ routeCount, base, runUrl }: SubtitleParams) => {
  const comparison =
    base === undefined
      ? 'no main report yet'
      : `against main at \`${base.label}\``
  const runLink = runUrl === undefined ? '' : ` · [workflow run](${runUrl})`

  return `<sub>Brotli · ${routeCount} routes · ${comparison}${runLink}</sub>`
}

const formatLooseBudgets = (looseLines: readonly BudgetLine[]) => {
  if (looseLines.length === 0) {
    return []
  }

  const names = formatTruncatedList(
    looseLines.map((line) => {
      return formatName(line)
    })
  )
  const isSingle = looseLines.length === 1

  return toAlert('TIP', [
    `${names} now ${isSingle ? 'needs' : 'need'} less than ${isSingle ? 'its budget' : 'their budgets'}. Run \`${UPDATE_COMMAND}\` to lock in the savings.`
  ])
}

export const formatComment = ({
  report,
  budget,
  baseBudget,
  base,
  runUrl
}: FormatCommentParams) => {
  const lines = toBudgetLines({ report, budget }).toSorted((lineA, lineB) => {
    return (
      Number(lineB.isShell) - Number(lineA.isShell) ||
      lineB.size.bytes - lineA.size.bytes
    )
  })
  const violations = checkBudget({ report, budget })
  const raisedBudgets =
    baseBudget === undefined ? [] : listRaisedBudgets({ budget, baseBudget })
  const looseLines = listLooseBudgetLines({ report, budget })
  const routeChanges = listRouteChanges(report, base)
  const growingChanges = routeChanges.filter((change) => {
    return (
      change.beforeBytes !== undefined &&
      change.afterBytes - change.beforeBytes >= NOTABLE_DELTA_BYTES
    )
  })
  const chunkChanges = base === undefined ? [] : listChunkChanges(report, base)
  const hasHeavierRoute = routeChanges.some((change) => {
    return change.afterBytes > (change.beforeBytes ?? 0)
  })
  const verdict = toVerdict({
    violations,
    raisedBudgets,
    growingChanges,
    looseLines
  })
  const changedNames = new Set(
    routeChanges.map((change) => {
      return change.name
    })
  )
  const highlightedLines = lines.filter((line) => {
    return (
      matchIsLineFailing(line) ||
      findRaisedJsBudget(raisedBudgets, line) !== undefined ||
      (base !== undefined && changedNames.has(line.name))
    )
  })
  const cautions = [
    ...violations.map(formatViolation),
    ...raisedBudgets.map(formatRaisedBudget)
  ]

  return [
    COMMENT_MARKER,
    `### 📦 Startup JS · ${verdict === 'pass' && (base === undefined || hasHeavierRoute) ? WITHIN_BUDGET_HEADLINE : HEADLINE_BY_VERDICT[verdict]}`,
    '',
    formatSubtitle({ routeCount: lines.length - 1, base, runUrl }),
    '',
    ...(cautions.length > 0 ? toAlert('CAUTION', cautions) : []),
    ...(growingChanges.length > 0 && violations.length === 0
      ? toAlert(
          'WARNING',
          growingChanges.map((change) => {
            return `\`${change.name}\` grows by ${formatSignedKb(change.afterBytes - (change.beforeBytes ?? 0))}.`
          })
        )
      : []),
    ...formatLooseBudgets(looseLines),
    ...(base === undefined
      ? toAlert('NOTE', [
          'The comparison starts once a push to `main` has uploaded its report.'
        ])
      : []),
    ...formatHighlightedLines({
      lines: highlightedLines,
      base,
      raisedBudgets,
      shellBytes: report.shell.bytes
    }),
    ...(chunkChanges.length === 0
      ? []
      : ['**What moved**', '', ...formatChunkTable(chunkChanges), '']),
    ...formatGoal({ report, budget }),
    '<details>',
    `<summary>📋 Every route</summary>`,
    '',
    ...formatLineTable({
      lines,
      base,
      raisedBudgets,
      shellBytes: report.shell.bytes
    }),
    '',
    '</details>',
    '',
    ...formatAgentBrief({
      verdict,
      violations,
      raisedBudgets,
      routeChanges,
      growingChanges,
      chunkChanges,
      base,
      hasBaseBudget: baseBudget !== undefined
    }),
    ''
  ].join('\n')
}
