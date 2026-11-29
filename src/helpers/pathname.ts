import type { LegalPageSlug } from '~/constants/legal'

export const buildMemePathname = (memeId: string) => {
  return `/memes/${memeId}`
}

export const buildCategoryPathname = (slug: string) => {
  return `/memes/category/${slug}`
}

export const buildLegalPagePathname = (slug: LegalPageSlug) => {
  return `/${slug}` as const
}
