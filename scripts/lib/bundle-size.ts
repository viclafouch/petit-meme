import { readFileSync } from 'node:fs'
import { z } from 'zod'
import type { StartupHrefs } from './bundle-size-startup-files.ts'

const BYTES_PER_KB = 1000
const BUDGET_HEADROOM_KB = 5
const BUDGET_GROWTH_KB = 0.5
const CHUNK_HASH_SUFFIX = /-[\w-]{8}\.js$/u

export const BUDGET_FILE = 'bundle-budget.json'
export const KB_UNIT = '\u00A0kB'
export const BUDGET_HEADROOM = `${BUDGET_HEADROOM_KB}${KB_UNIT}`
export const BUDGET_GROWTH = `${BUDGET_GROWTH_KB}${KB_UNIT}`

const bytesSchema = z.number().int().nonnegative()

const jsSizeSchema = z.object({
  bytes: bytesSchema,
  chunks: z.record(z.string(), bytesSchema)
})

export type JsSize = z.infer<typeof jsSizeSchema>

export const bundleReportSchema = z.object({
  shell: jsSizeSchema,
  routes: z.record(z.string(), jsSizeSchema)
})

export type BundleReport = z.infer<typeof bundleReportSchema>

const kbByRouteSchema = z.record(z.string(), z.number().positive())

const bundleBudgetSchema = z.object({
  goal: z.object({
    startupJs: z.number().positive(),
    routeJs: z.number().positive(),
    firstViewCss: z.number().positive()
  }),
  shellJs: z.number().positive(),
  routeJs: kbByRouteSchema,
  firstViewCss: kbByRouteSchema
})

export type BundleBudget = z.infer<typeof bundleBudgetSchema>

export type BudgetedReport = {
  report: BundleReport
  budget: BundleBudget
}

export type BudgetLine = {
  name: string
  isShell: boolean
  size: JsSize
  budgetKb: number | undefined
}

export type BudgetViolation =
  | { kind: 'over'; name: string; bytes: number; budgetKb: number }
  | { kind: 'missing'; name: string; bytes: number }
  | { kind: 'stale'; name: string; budgetKb: number }

export type RaisedBudget = {
  kind: 'shellJs' | 'routeJs' | 'firstViewCss'
  name: string
  beforeKb: number
  afterKb: number
}

export const formatKb = (bytes: number) => {
  return `${(bytes / BYTES_PER_KB).toFixed(1)}${KB_UNIT}`
}

export const toBudgetBytes = (budgetKb: number) => {
  return budgetKb * BYTES_PER_KB
}

const matchIsOverBudget = (bytes: number, budgetKb: number) => {
  return bytes > toBudgetBytes(budgetKb)
}

export const matchIsLineFailing = (line: BudgetLine) => {
  if (line.budgetKb === undefined) {
    return !line.isShell
  }

  return matchIsOverBudget(line.size.bytes, line.budgetKb)
}

const toChunkName = (href: string) => {
  return (href.split('/').at(-1) ?? href).replace(CHUNK_HASH_SUFFIX, '')
}

type MeasureBundleParams = {
  startupHrefs: StartupHrefs
  sizeOf: (href: string) => number
}

export const measureBundle = ({
  startupHrefs,
  sizeOf
}: MeasureBundleParams): BundleReport => {
  const measureHrefs = (hrefs: readonly string[]): JsSize => {
    const chunks: Record<string, number> = {}

    for (const href of hrefs) {
      const chunkName = toChunkName(href)
      chunks[chunkName] = (chunks[chunkName] ?? 0) + sizeOf(href)
    }

    return {
      bytes: Object.values(chunks).reduce((total, bytes) => {
        return total + bytes
      }, 0),
      chunks
    }
  }

  return {
    shell: measureHrefs(startupHrefs.shell),
    routes: Object.fromEntries(
      Object.entries(startupHrefs.routes).map(([routePath, hrefs]) => {
        return [routePath, measureHrefs(hrefs)]
      })
    )
  }
}

export const toBudgetLines = ({
  report,
  budget
}: BudgetedReport): BudgetLine[] => {
  const routeLines = Object.entries(report.routes).map(
    ([routePath, size]): BudgetLine => {
      return {
        name: routePath,
        isShell: false,
        size,
        budgetKb: budget.routeJs[routePath]
      }
    }
  )

  return [
    {
      name: 'Shell',
      isShell: true,
      size: report.shell,
      budgetKb: budget.shellJs
    },
    ...routeLines
  ]
}

export const checkBudget = ({
  report,
  budget
}: BudgetedReport): BudgetViolation[] => {
  const lineViolations = toBudgetLines({ report, budget }).flatMap(
    (line): BudgetViolation[] => {
      if (!matchIsLineFailing(line)) {
        return []
      }

      return line.budgetKb === undefined
        ? [{ kind: 'missing', name: line.name, bytes: line.size.bytes }]
        : [
            {
              kind: 'over',
              name: line.name,
              bytes: line.size.bytes,
              budgetKb: line.budgetKb
            }
          ]
    }
  )

  const staleViolations = Object.entries(budget.routeJs).flatMap(
    ([routePath, budgetKb]): BudgetViolation[] => {
      return Object.hasOwn(report.routes, routePath)
        ? []
        : [{ kind: 'stale', name: routePath, budgetKb }]
    }
  )

  return [...lineViolations, ...staleViolations]
}

const toTightBudgetKb = (bytes: number) => {
  return Math.ceil(bytes / BYTES_PER_KB) + BUDGET_HEADROOM_KB
}

type BuildBudgetParams = BudgetedReport & {
  allowGrowth: boolean
}

export const buildBudget = ({
  report,
  budget,
  allowGrowth
}: BuildBudgetParams): BundleBudget => {
  const toUpdatedBudgetKb = (bytes: number, budgetKb: number | undefined) => {
    const tightBudgetKb = toTightBudgetKb(bytes)

    if (budgetKb === undefined) {
      return tightBudgetKb
    }

    return allowGrowth && matchIsOverBudget(bytes, budgetKb)
      ? budgetKb + BUDGET_GROWTH_KB
      : Math.min(budgetKb, tightBudgetKb)
  }

  const routeJs = Object.fromEntries(
    Object.entries(report.routes)
      .toSorted(([routeA], [routeB]) => {
        return routeA.localeCompare(routeB)
      })
      .map(([routePath, size]) => {
        return [
          routePath,
          toUpdatedBudgetKb(size.bytes, budget.routeJs[routePath])
        ]
      })
  )

  return {
    ...budget,
    shellJs: toUpdatedBudgetKb(report.shell.bytes, budget.shellJs),
    routeJs
  }
}

type ListRaisedBudgetsParams = {
  budget: BundleBudget
  baseBudget: BundleBudget
}

export const listRaisedBudgets = ({
  budget,
  baseBudget
}: ListRaisedBudgetsParams): RaisedBudget[] => {
  const toRaised = (
    kind: RaisedBudget['kind'],
    kbByRoute: Record<string, number>,
    baseKbByRoute: Record<string, number>
  ) => {
    return Object.entries(kbByRoute).flatMap(
      ([name, afterKb]): RaisedBudget[] => {
        const beforeKb = baseKbByRoute[name]

        return beforeKb === undefined || afterKb <= beforeKb
          ? []
          : [{ kind, name, beforeKb, afterKb }]
      }
    )
  }

  return [
    ...toRaised(
      'shellJs',
      { Shell: budget.shellJs },
      { Shell: baseBudget.shellJs }
    ),
    ...toRaised('routeJs', budget.routeJs, baseBudget.routeJs),
    ...toRaised('firstViewCss', budget.firstViewCss, baseBudget.firstViewCss)
  ]
}

export const listLooseBudgetLines = ({ report, budget }: BudgetedReport) => {
  return toBudgetLines({ report, budget }).filter((line) => {
    return (
      line.budgetKb !== undefined &&
      line.budgetKb - toTightBudgetKb(line.size.bytes) >= BUDGET_HEADROOM_KB
    )
  })
}

export const readBundleBudget = (path = BUDGET_FILE) => {
  return bundleBudgetSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}
