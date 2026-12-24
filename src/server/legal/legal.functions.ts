import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { LEGAL_PAGE_SLUGS, type LegalPageSlug } from '~/constants/legal'
import { getLocale, type Locale } from '~/paraglide/runtime'

type LoadMarkdown = () => Promise<{ default: string }>

const LEGAL_MARKDOWN = {
  'terms-of-use': {
    fr: () => {
      return import('~/server/legal/fr/terms-of-use.md?raw')
    },
    en: () => {
      return import('~/server/legal/en/terms-of-use.md?raw')
    }
  },
  privacy: {
    fr: () => {
      return import('~/server/legal/fr/privacy.md?raw')
    },
    en: () => {
      return import('~/server/legal/en/privacy.md?raw')
    }
  },
  'mentions-legales': {
    fr: () => {
      return import('~/server/legal/fr/mentions-legales.md?raw')
    },
    en: () => {
      return import('~/server/legal/en/mentions-legales.md?raw')
    }
  },
  dmca: {
    fr: () => {
      return import('~/server/legal/fr/dmca.md?raw')
    },
    en: () => {
      return import('~/server/legal/en/dmca.md?raw')
    }
  }
} as const satisfies Record<LegalPageSlug, Record<Locale, LoadMarkdown>>

const LEGAL_PAGE_SCHEMA = z.object({ page: z.enum(LEGAL_PAGE_SLUGS) })

export const getLegalMarkdown = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    return LEGAL_PAGE_SCHEMA.parse(data)
  })
  .handler(async ({ data }) => {
    const module = await LEGAL_MARKDOWN[data.page][getLocale()]()

    return module.default
  })
