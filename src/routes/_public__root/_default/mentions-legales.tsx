import { createFileRoute } from '@tanstack/react-router'
import { renderJsonLdScripts } from '~/lib/seo/page-json-ld'
import { LegalPage } from './-components/legal-page'
import { buildLegalPageHead, loadLegalPage } from './-lib/legal-page'

export const Route = createFileRoute(
  '/_public__root/_default/mentions-legales'
)({
  component: () => {
    return <LegalPage from="/_public__root/_default/mentions-legales" />
  },
  staleTime: Infinity,
  preloadStaleTime: Infinity,
  loader: () => {
    return loadLegalPage('mentions-legales')
  },
  scripts: renderJsonLdScripts,
  head: () => {
    return buildLegalPageHead('mentions-legales')
  }
})
