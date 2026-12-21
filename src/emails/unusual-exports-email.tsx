import {
  EmailButton,
  EmailCallout,
  EmailDetails,
  EmailParagraph
} from './email-blocks'
import { EmailLayout } from './email-layout'
import { UNUSUAL_EXPORTS_HEADING } from './subjects'

type UnusualExportsEmailProps = {
  requesterName: string
  exportCount: number
  adminUrl: string
}

export const UnusualExportsEmail = ({
  requesterName,
  exportCount,
  adminUrl
}: UnusualExportsEmailProps) => {
  return (
    <EmailLayout
      preview={UNUSUAL_EXPORTS_HEADING}
      heading={UNUSUAL_EXPORTS_HEADING}
      locale="fr"
    >
      <EmailCallout tone="warning">
        Son rythme reste assez calme pour ne pas être bloqué. Rien ne change
        pour cette personne tant que tu ne fais rien.
      </EmailCallout>
      <EmailDetails
        details={[
          { label: 'Qui', value: requesterName },
          {
            label: 'Téléchargements et partages en 24 heures',
            value: String(exportCount)
          }
        ]}
      />
      <EmailParagraph>
        Des Memes tous différents, à intervalle régulier, signalent un script
        qui vide la bibliothèque lentement. Si c’est un compte, tu peux le
        bannir depuis sa fiche.
      </EmailParagraph>
      <EmailButton href={adminUrl}>Voir son activité</EmailButton>
    </EmailLayout>
  )
}

UnusualExportsEmail.PreviewProps = {
  requesterName: 'Camille',
  exportCount: 42,
  adminUrl: 'https://petit-meme.io/admin'
} satisfies UnusualExportsEmailProps

export default UnusualExportsEmail
