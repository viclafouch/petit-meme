export type AlgoliaPeriodUsage = {
  searchRequests: number
  cap: number
  estimatedCostUsd: number
  periodStart: Date
  nextPeriodStart: Date
}

export type AlgoliaUsageNotice =
  | ({ kind: 'warning' } & AlgoliaPeriodUsage)
  | ({ kind: 'capped' } & AlgoliaPeriodUsage)
  | { kind: 'check-failed' }

const ALGOLIA_USAGE_HEADINGS = {
  warning: 'Algolia approche du plafond',
  capped: 'La bibliothèque tourne sur Postgres',
  'check-failed': 'Le compteur Algolia ne répond pas'
} as const satisfies Record<AlgoliaUsageNotice['kind'], string>

const ALGOLIA_USAGE_ICONS = {
  warning: '⚠️',
  capped: '🛑',
  'check-failed': '⚠️'
} as const satisfies Record<AlgoliaUsageNotice['kind'], string>

export const formatAlgoliaUsageHeading = (kind: AlgoliaUsageNotice['kind']) => {
  return `${ALGOLIA_USAGE_ICONS[kind]} ${ALGOLIA_USAGE_HEADINGS[kind]}`
}

export const formatAlgoliaUsageSubject = (kind: AlgoliaUsageNotice['kind']) => {
  return `${formatAlgoliaUsageHeading(kind)} — Petit Meme`
}
