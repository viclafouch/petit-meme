import { DAY } from '~/constants/time'
import { formatDate } from '~/helpers/date'
import {
  type AlgoliaPeriodUsage,
  type AlgoliaUsageNotice,
  formatAlgoliaUsageHeading
} from './algolia-usage-notice'
import {
  EmailButton,
  EmailCallout,
  EmailDetails,
  EmailParagraph
} from './email-blocks'
import { EmailLayout } from './email-layout'

const ALGOLIA_DASHBOARD_URL = 'https://dashboard.algolia.com/'

const countFormatter = new Intl.NumberFormat('fr')
const usdFormatter = new Intl.NumberFormat('fr', {
  style: 'currency',
  currency: 'USD'
})

const formatDay = (date: Date) => {
  return formatDate(date, 'fr', { day: 'numeric', month: 'long' })
}

const buildUsageDetails = (usage: AlgoliaPeriodUsage) => {
  return [
    {
      label: 'Recherches de la période',
      value: `${countFormatter.format(usage.searchRequests)} / ${countFormatter.format(usage.cap)}`
    },
    {
      label: 'Coût estimé, hors taxes',
      value: usdFormatter.format(usage.estimatedCostUsd)
    },
    {
      label: 'Période',
      value: `du ${formatDay(usage.periodStart)} au ${formatDay(new Date(usage.nextPeriodStart.getTime() - DAY))}`
    }
  ]
}

type AlgoliaUsageBodyProps = {
  notice: AlgoliaUsageNotice
}

const AlgoliaUsageBody = ({ notice }: AlgoliaUsageBodyProps) => {
  if (notice.kind === 'check-failed') {
    return (
      <>
        <EmailCallout tone="warning">
          Le site n’arrive plus à lire la consommation Algolia. Tant que ça
          dure, la bibliothèque reste sur Algolia et le plafond ne la protège
          plus.
        </EmailCallout>
        <EmailParagraph>
          Le détail de l’erreur est dans Sentry. Un nouvel e-mail part chaque
          jour où la lecture échoue encore.
        </EmailParagraph>
      </>
    )
  }

  const resetDay = formatDay(notice.nextPeriodStart)

  return (
    <>
      {notice.kind === 'warning' ? (
        <EmailCallout tone="warning">
          La période en cours approche du plafond. Une fois atteint, la
          bibliothèque et la recherche passeront sur Postgres jusqu’au{' '}
          {resetDay}.
        </EmailCallout>
      ) : (
        <EmailCallout tone="danger">
          Le plafond est atteint : la bibliothèque et la recherche tournent sur
          Postgres jusqu’au {resetDay}. La recherche y tolère moins les fautes
          de frappe.
        </EmailCallout>
      )}
      <EmailDetails details={buildUsageDetails(notice)} />
    </>
  )
}

type AlgoliaUsageEmailProps = {
  notice: AlgoliaUsageNotice
}

export const AlgoliaUsageEmail = ({ notice }: AlgoliaUsageEmailProps) => {
  const heading = formatAlgoliaUsageHeading(notice.kind)

  return (
    <EmailLayout preview={heading} heading={heading} locale="fr">
      <AlgoliaUsageBody notice={notice} />
      <EmailButton href={ALGOLIA_DASHBOARD_URL}>
        Ouvrir le tableau de bord Algolia
      </EmailButton>
    </EmailLayout>
  )
}

AlgoliaUsageEmail.PreviewProps = {
  notice: {
    kind: 'warning',
    searchRequests: 41_000,
    cap: 50_000,
    estimatedCostUsd: 15.5,
    periodStart: new Date('2026-12-13T00:00:00.000Z'),
    nextPeriodStart: new Date('2027-01-13T00:00:00.000Z')
  }
} satisfies AlgoliaUsageEmailProps

export default AlgoliaUsageEmail
