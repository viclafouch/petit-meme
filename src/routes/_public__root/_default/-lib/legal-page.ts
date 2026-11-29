import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import type { LegalPageSlug } from '~/constants/legal'
import { buildLegalPagePathname } from '~/helpers/pathname'
import { buildPageSeo } from '~/lib/seo/meta'
import { getBreadcrumbJsonLd } from '~/lib/seo/page-json-ld'
import { m } from '~/paraglide/messages'
import { getLocale, type Locale } from '~/paraglide/runtime'

type LegalPageEntry = {
  title: () => string
  description: () => string
  loadMarkdown: Record<Locale, () => Promise<{ default: string }>>
}

const LEGAL_PAGES = {
  'terms-of-use': {
    title: m.legal_terms_title,
    description: m.legal_terms_description,
    loadMarkdown: {
      fr: () => {
        return import('~/server/legal/fr/terms-of-use.md?raw')
      },
      en: () => {
        return import('~/server/legal/en/terms-of-use.md?raw')
      }
    }
  },
  privacy: {
    title: m.legal_privacy_title,
    description: m.legal_privacy_description,
    loadMarkdown: {
      fr: () => {
        return import('~/server/legal/fr/privacy.md?raw')
      },
      en: () => {
        return import('~/server/legal/en/privacy.md?raw')
      }
    }
  },
  'mentions-legales': {
    title: m.legal_mentions_title,
    description: m.legal_mentions_description,
    loadMarkdown: {
      fr: () => {
        return import('~/server/legal/fr/mentions-legales.md?raw')
      },
      en: () => {
        return import('~/server/legal/en/mentions-legales.md?raw')
      }
    }
  },
  dmca: {
    title: m.legal_dmca_title,
    description: m.legal_dmca_description,
    loadMarkdown: {
      fr: () => {
        return import('~/server/legal/fr/dmca.md?raw')
      },
      en: () => {
        return import('~/server/legal/en/dmca.md?raw')
      }
    }
  }
} as const satisfies Record<LegalPageSlug, LegalPageEntry>

const matchIsLegalPageSlug = (value: unknown): value is LegalPageSlug => {
  return typeof value === 'string' && Object.hasOwn(LEGAL_PAGES, value)
}

const LEGAL_PAGE_SCHEMA = z.object({
  page: z.custom<LegalPageSlug>(matchIsLegalPageSlug)
})

const getLegalMarkdown = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    return LEGAL_PAGE_SCHEMA.parse(data)
  })
  .handler(async ({ data }) => {
    const module = await LEGAL_PAGES[data.page].loadMarkdown[getLocale()]()

    return module.default
  })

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
