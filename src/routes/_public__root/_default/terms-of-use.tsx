import { createFileRoute } from '@tanstack/react-router'
import { renderJsonLdScripts } from '~/lib/seo/page-json-ld'
import { LegalPage } from './-components/legal-page'
import { buildLegalPageHead, loadLegalPage } from './-lib/legal-page'

export const Route = createFileRoute('/_public__root/_default/terms-of-use')({
  component: () => {
    return <LegalPage from="/_public__root/_default/terms-of-use" />
  },
  staleTime: Infinity,
  preloadStaleTime: Infinity,
  loader: () => {
    return loadLegalPage('terms-of-use')
  },
  scripts: renderJsonLdScripts,
  head: () => {
    return buildLegalPageHead('terms-of-use')
  }
})
