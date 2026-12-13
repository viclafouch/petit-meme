import type { AlgoliaPeriodUsage } from '~/constants/algolia'
import { formatDate } from '~/helpers/date'

export type AlgoliaUsageNotice =
  | ({ kind: 'warning' } & AlgoliaPeriodUsage)
  | ({ kind: 'capped' } & AlgoliaPeriodUsage)
  | { kind: 'check-failed' }

const ALGOLIA_USAGE_HEADINGS = {
  warning: 'Recherches Algolia : bientôt au plafond',
  capped: 'Recherches Algolia : plafond atteint, bascule sur Postgres',
  'check-failed': 'Recherches Algolia : le compteur ne répond plus'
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

const usdFormatter = new Intl.NumberFormat('fr', {
  style: 'currency',
  currency: 'USD'
})

export const formatUsd = (amount: number) => {
  return usdFormatter.format(amount)
}

export const formatDayMonth = (date: Date) => {
  return formatDate(date, 'fr', { day: 'numeric', month: 'long' })
}
