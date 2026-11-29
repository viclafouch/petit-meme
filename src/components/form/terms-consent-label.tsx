import { Link } from '@tanstack/react-router'
import { m } from '~/paraglide/messages'

type TermsConsentLabelProps = {
  prefix: string
}

export const TermsConsentLabel = ({ prefix }: TermsConsentLabelProps) => {
  return (
    <>
      {prefix}
      <Link
        to="/terms-of-use"
        className="text-info underline"
        target="_blank"
        rel="noopener noreferrer"
      >
        {m.auth_terms_link_text()}
      </Link>
      {m.auth_accept_terms_and()}
      <Link
        to="/privacy"
        className="text-info underline"
        target="_blank"
        rel="noopener noreferrer"
      >
        {m.auth_privacy_link_text()}
      </Link>
    </>
  )
}
