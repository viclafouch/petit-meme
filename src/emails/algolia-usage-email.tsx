import { Text } from 'react-email'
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

const formatLastDay = (nextPeriodStart: Date) => {
  return formatDay(new Date(nextPeriodStart.getTime() - DAY))
}

const buildUsageDetails = (usage: AlgoliaPeriodUsage) => {
  return [
    {
      label: 'Recherches facturées cette période',
      value: countFormatter.format(usage.searchRequests)
    },
    {
      label: 'Plafond de Petit Meme',
      value: countFormatter.format(usage.cap)
    },
    {
      label: 'Facture estimée, hors taxes',
      value: usdFormatter.format(usage.estimatedCostUsd)
    },
    {
      label: 'Facture au plafond, hors taxes',
      value: usdFormatter.format(usage.capCostUsd)
    },
    {
      label: 'Période de facturation',
      value: `du ${formatDay(usage.periodStart)} au ${formatLastDay(usage.nextPeriodStart)}`
    }
  ]
}

type EmailTopicProps = {
  title: string
  children: React.ReactNode
}

const EmailTopic = ({ title, children }: EmailTopicProps) => {
  return (
    <>
      <Text className="m-0 mt-6 mb-2 text-sm leading-6 font-semibold text-brand">
        {title}
      </Text>
      {children}
    </>
  )
}

const WhyTheCap = () => {
  return (
    <EmailTopic title="Pourquoi ce plafond ?">
      <EmailParagraph>
        Algolia fait tourner la recherche et la bibliothèque. Il facture chaque
        recherche au-delà d’un quota gratuit par mois, et chaque page de la
        bibliothèque compte comme une recherche, mots tapés ou non. Son budget
        ne fait qu’envoyer une alerte : rien chez Algolia n’arrête la dépense.
      </EmailParagraph>
      <EmailParagraph>
        Petit Meme s’impose donc un plafond de recherches par période de
        facturation. Le compteur est relu chaque heure, donc la facture reste
        autour de la « facture au plafond », même si des robots ou un pic de
        trafic s’emballent.
      </EmailParagraph>
    </EmailTopic>
  )
}

const WhatToCheck = () => {
  return (
    <EmailTopic title="Que regarder ?">
      <EmailParagraph>
        Dans le tableau de bord Algolia, les recherches les plus fréquentes
        montrent d’où vient la hausse. Des mots-clés de Memes répétés à
        l’identique, ou une montée brutale en quelques jours, signalent des
        robots : le pare-feu Vercel et le robots.txt les arrêtent. Si c’est du
        vrai trafic, le plafond se relève dans src/constants/algolia.ts.
      </EmailParagraph>
    </EmailTopic>
  )
}

type AlgoliaUsageBodyProps = {
  notice: AlgoliaUsageNotice
}

const AlgoliaUsageBody = ({ notice }: AlgoliaUsageBodyProps) => {
  if (notice.kind === 'check-failed') {
    return (
      <>
        <EmailCallout tone="warning">
          Petit Meme n’arrive plus à lire combien de recherches Algolia lui
          facture. Tant que ça dure, le plafond ne protège plus la facture.
        </EmailCallout>
        <EmailTopic title="Pourquoi c’est important ?">
          <EmailParagraph>
            Chaque heure, Petit Meme lit le nombre de recherches qu’Algolia lui
            facture ce mois-ci. C’est ce compteur qui permet de quitter Algolia
            avant que la facture ne dépasse le plafond. Sans lui, la
            bibliothèque reste sur Algolia, sans limite de coût.
          </EmailParagraph>
        </EmailTopic>
        <EmailTopic title="Que regarder ?">
          <EmailParagraph>
            L’erreur est dans Sentry, sous « Algolia usage check failed ». Les
            causes probables : la clé admin Algolia a changé ou a été révoquée,
            ou l’API Usage d’Algolia est en panne. Un nouvel e-mail part chaque
            jour tant que la lecture échoue.
          </EmailParagraph>
        </EmailTopic>
      </>
    )
  }

  const resetDay = formatDay(notice.nextPeriodStart)

  return (
    <>
      {notice.kind === 'warning' ? (
        <EmailCallout tone="warning">
          Les recherches Algolia de cette période approchent du plafond que
          Petit Meme s’impose. Rien ne change encore pour les visiteurs.
        </EmailCallout>
      ) : (
        <EmailCallout tone="danger">
          Le plafond de recherches Algolia est atteint : jusqu’au {resetDay}, la
          bibliothèque et la recherche tournent sur Postgres, et la facture
          Algolia n’augmente plus.
        </EmailCallout>
      )}
      <EmailDetails details={buildUsageDetails(notice)} />
      <WhyTheCap />
      <EmailTopic title="Ce qui se passe au plafond">
        <EmailParagraph>
          Le site reste entier : la liste, les catégories, les tris et la
          recherche répondent depuis Postgres. La recherche y tolère moins les
          fautes de frappe et classe plus simplement. La recherche IA reste sur
          Algolia, bornée par son propre quota. Le {resetDay}, une nouvelle
          période commence et tout repasse sur Algolia, sans rien à faire.
        </EmailParagraph>
      </EmailTopic>
      <WhatToCheck />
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
    capCostUsd: 20,
    periodStart: new Date('2026-12-13T00:00:00.000Z'),
    nextPeriodStart: new Date('2027-01-13T00:00:00.000Z')
  }
} satisfies AlgoliaUsageEmailProps

export default AlgoliaUsageEmail
