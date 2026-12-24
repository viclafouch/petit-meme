import type { LegalPageSlug } from '~/constants/legal'
import { buildLegalPagePathname } from '~/helpers/pathname'
import { buildPageSeo } from '~/lib/seo/meta'
import { getBreadcrumbJsonLd } from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import { getLegalMarkdown } from '~/server/legal/legal.functions'

type LegalPageEntry = {
  title: () => string
  description: () => string
}

const LEGAL_PAGES = {
  'terms-of-use': {
    title: m.legal_terms_title,
    description: m.legal_terms_description
  },
  privacy: {
    title: m.legal_privacy_title,
    description: m.legal_privacy_description
  },
  'mentions-legales': {
    title: m.legal_mentions_title,
    description: m.legal_mentions_description
  },
  dmca: {
    title: m.legal_dmca_title,
    description: m.legal_dmca_description
  }
} as const satisfies Record<LegalPageSlug, LegalPageEntry>

export const loadLegalPage = async (page: LegalPageSlug) => {
  return {
    markdown: await getLegalMarkdown({ data: { page } }),
    jsonLd: getBreadcrumbJsonLd([
      {
        name: LEGAL_PAGES[page].title(),
        pathname: buildLegalPagePathname(page)
      }
    ])
  }
}

export const buildLegalPageHead = (page: LegalPageSlug) => {
  return buildPageSeo({
    ogType: 'legal',
    title: LEGAL_PAGES[page].title(),
    description: LEGAL_PAGES[page].description(),
    pathname: buildLegalPagePathname(page)
  })
}
