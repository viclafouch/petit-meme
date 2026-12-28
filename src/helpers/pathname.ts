import type { LegalPageSlug } from '~/constants/legal'

const MEME_PATHNAME =
  /^(?:\/en)?\/memes\/(?!(?:ai-search|bookmarks|search)$)[^/]+$/u

export const buildMemePathname = (memeId: string) => {
  return `/memes/${memeId}`
}

export const matchIsMemePathname = (pathname: string) => {
  return MEME_PATHNAME.test(pathname)
}

export const buildCategoryPathname = (slug: string) => {
  return `/memes/category/${slug}`
}

export const buildLegalPagePathname = (slug: LegalPageSlug) => {
  return `/${slug}` as const
}
