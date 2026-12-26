import {
  type BaseReport,
  findStartupSize,
  UNCHANGED_DELTA_BYTES
} from './bundle-size-chunk-changes.ts'
import type {
  BudgetLine,
  BudgetViolation,
  BundleReport,
  RaisedBudget
} from './bundle-size.ts'

export const NOTABLE_DELTA_BYTES = 10_000

export type RouteChange = {
  name: string
  beforeBytes: number | undefined
  afterBytes: number
}

export type Verdict = 'fail' | 'raised' | 'grow' | 'tighten' | 'pass'

export const listRouteChanges = (
  report: BundleReport,
  base: BaseReport | undefined
): RouteChange[] => {
  if (base === undefined) {
    return []
  }

  return Object.keys(report.routes).flatMap((name) => {
    const afterBytes = findStartupSize(report, name)?.bytes ?? 0
    const beforeBytes = findStartupSize(base.report, name)?.bytes

    if (
      beforeBytes !== undefined &&
      Math.abs(afterBytes - beforeBytes) < UNCHANGED_DELTA_BYTES
    ) {
      return []
    }

    return [{ name, beforeBytes, afterBytes }]
  })
}

type VerdictParams = {
  violations: readonly BudgetViolation[]
  raisedBudgets: readonly RaisedBudget[]
  growingChanges: readonly RouteChange[]
  looseLines: readonly BudgetLine[]
}

export const toVerdict = ({
  violations,
  raisedBudgets,
  growingChanges,
  looseLines
}: VerdictParams): Verdict => {
  if (violations.length > 0) {
    return 'fail'
  }

  if (raisedBudgets.length > 0) {
    return 'raised'
  }

  if (growingChanges.length > 0) {
    return 'grow'
  }

  return looseLines.length > 0 ? 'tighten' : 'pass'
}
