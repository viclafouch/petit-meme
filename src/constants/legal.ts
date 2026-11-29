export const LEGAL_PAGE_SLUGS = [
  'terms-of-use',
  'privacy',
  'mentions-legales',
  'dmca'
] as const

export type LegalPageSlug = (typeof LEGAL_PAGE_SLUGS)[number]
