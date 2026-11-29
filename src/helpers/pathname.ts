export const buildMemePathname = (memeId: string) => {
  return `/memes/${memeId}`
}

export const buildCategoryPathname = (slug: string) => {
  return `/memes/category/${slug}`
}
