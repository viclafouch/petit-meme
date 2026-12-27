import type { BaseReport, ChunkChange } from './bundle-size-chunk-changes.ts'
import type { RouteChange, Verdict } from './bundle-size-verdict.ts'
import {
  BUDGET_FILE,
  BUDGET_GROWTH,
  BUDGET_HEADROOM,
  type BudgetViolation,
  type RaisedBudget
} from './bundle-size.ts'

const AGENT_CHUNK_CHANGES = 40
export const UPDATE_COMMAND = 'pnpm run bundle-size --update'
const ALLOW_GROWTH_FLAG = '--allow-growth'
const MEASURE_COMMAND = 'pnpm run build:e2e && pnpm run bundle-size'

const formatNameList = (names: readonly string[]) => {
  return names
    .map((name) => {
      return `\`${name}\``
    })
    .join(', ')
}

type AgentPromptParams = {
  verdict: Verdict
  violations: readonly BudgetViolation[]
  raisedBudgets: readonly RaisedBudget[]
  growingChanges: readonly RouteChange[]
}

const toAgentPrompt = ({
  verdict,
  violations,
  raisedBudgets,
  growingChanges
}: AgentPromptParams) => {
  switch (verdict) {
    case 'fail':
      return [
        `The bundle-size check fails on this branch: ${violations
          .map((violation) => {
            return `\`${violation.name}\` (${violation.kind})`
          })
          .join(', ')}.`,
        'For a route over budget, read `chunkChanges` in the data below to see which chunks grew, then run `pnpm run build:analyze` and use the Chunks graph path selector in Vite DevTools to find the import that pulls them into the route. Move that code behind a dynamic import, swap it for a lighter dependency, or take it out of the route.',
        `For a route with no budget or a stale one, run \`${UPDATE_COMMAND}\` and commit \`${BUDGET_FILE}\`.`,
        `\`${UPDATE_COMMAND}\` only lowers budgets. Raise one only when the growth is intended, with \`${UPDATE_COMMAND} ${ALLOW_GROWTH_FLAG}\`, and say why in the PR description.`,
        `Done when \`${MEASURE_COMMAND}\` exits 0.`
      ].join('\n')
    case 'raised':
      return [
        `This change raises ${raisedBudgets.length === 1 ? 'a budget' : `${raisedBudgets.length} budgets`} against main: ${formatNameList(
          raisedBudgets.map((raisedBudget) => {
            return raisedBudget.name
          })
        )}. See \`raisedBudgets\` in the data below.`,
        'Keep a raise only when the growth is intended, and say why in the PR description.',
        `Otherwise restore main's budgets with \`git checkout origin/main -- ${BUDGET_FILE}\`, then cut the growth until \`${MEASURE_COMMAND}\` exits 0.`
      ].join('\n')
    case 'grow':
      return [
        `This change grows the startup JS of ${growingChanges.length} ${growingChanges.length === 1 ? 'route' : 'routes'} while staying within budget: ${formatNameList(
          growingChanges.map((change) => {
            return change.name
          })
        )}.`,
        'Check that each growth in `chunkChanges` is code the first view needs. Code a later interaction needs belongs behind a dynamic import.'
      ].join('\n')
    case 'tighten':
      return `Lock in the savings: run \`${UPDATE_COMMAND}\`, then commit \`${BUDGET_FILE}\`.`
    case 'pass':
      return null
    default:
      return verdict satisfies never
  }
}

type AgentBriefParams = AgentPromptParams & {
  routeChanges: readonly RouteChange[]
  chunkChanges: readonly ChunkChange[]
  base: BaseReport | undefined
  hasBaseBudget: boolean
}

export const formatAgentBrief = ({
  verdict,
  violations,
  raisedBudgets,
  routeChanges,
  growingChanges,
  chunkChanges,
  base,
  hasBaseBudget
}: AgentBriefParams) => {
  const prompt = toAgentPrompt({
    verdict,
    violations,
    raisedBudgets,
    growingChanges
  })
  const data = {
    verdict,
    base:
      base === undefined
        ? null
        : { commit: base.label, runId: base.runId ?? null },
    violations,
    raisedBudgets,
    routeChanges,
    chunkChanges: chunkChanges.slice(0, AGENT_CHUNK_CHANGES)
  }
  const compareOptions = [
    ...(base?.runId === undefined
      ? []
      : ['--base /tmp/main-bundle-size/report.json']),
    ...(hasBaseBudget ? ['--base-budget /tmp/main-budget.json'] : [])
  ]

  return [
    '<details>',
    '<summary>🤖 Agent brief</summary>',
    '',
    '**What this measures.** The Brotli size of each JS file the server-rendered page of a route modulepreloads, read from the TanStack Start manifest of `pnpm run build:e2e`. The shell is what the root route preloads on every page. Route JS is what a route adds on top, each file counted once. Startup JS is both, and every comparison with main runs on it: Rolldown moves code between the shell and the routes from one build to the next, and only the startup JS of a page tells what its visitor downloads. Sizes in the data are bytes.',
    '',
    `**Rules.** Budgets live in \`${BUDGET_FILE}\` as a one-way ratchet: the size when last updated, plus ${BUDGET_HEADROOM}. \`${UPDATE_COMMAND}\` only lowers them, and \`${ALLOW_GROWTH_FLAG}\` raises them by ${BUDGET_GROWTH}, flagged in red against main. Never raise one to turn the check green: a bigger rise waits for the word of Victor. Chunk names drop the Rolldown hash: \`meme-card\` stands for \`meme-card-<hash>.js\`. Two chunks with the same name add up, and a chunk loaded by every route reads \`every route\`. A chunk that grows while no route loading it gets heavier shows ⚪, with \`isRegression: false\`: Rolldown renamed or merged it, and only red chunks explain a heavier route. A chunk Rolldown renamed reads \`old\` → \`new\`, with \`renamedFrom\`. First-view CSS is gated apart, by \`e2e/first-view.spec.ts\` against \`firstViewCss\`.`,
    '',
    '**Reproduce**',
    '',
    '```sh',
    'pnpm run build:e2e',
    ...(base?.runId === undefined
      ? []
      : [
          `gh run download ${base.runId} --name bundle-size --dir /tmp/main-bundle-size`
        ]),
    ...(hasBaseBudget
      ? [`git show origin/main:${BUDGET_FILE} > /tmp/main-budget.json`]
      : []),
    ['pnpm run bundle-size', ...compareOptions].join(' '),
    'pnpm run build:analyze',
    '```',
    '',
    ...(prompt === null
      ? []
      : ['**Prompt**', '', '```text', prompt, '```', '']),
    '**Data**',
    '',
    '```json',
    JSON.stringify(data, null, 2),
    '```',
    '',
    '</details>'
  ]
}
