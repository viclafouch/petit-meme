export type ThumbnailPriority = 'lcp' | 'eager' | 'lazy'

const EAGER_THUMBNAIL_COUNT = 10

export const toThumbnailPriority = (
  index: number,
  isAboveTheFold = true
): ThumbnailPriority => {
  if (!isAboveTheFold) {
    return 'lazy'
  }

  if (index === 0) {
    return 'lcp'
  }

  return index < EAGER_THUMBNAIL_COUNT ? 'eager' : 'lazy'
}

export const toThumbnailLoadingProps = (priority: ThumbnailPriority) => {
  return {
    loading: priority === 'lazy' ? 'lazy' : undefined,
    fetchPriority: priority === 'lcp' ? 'high' : undefined
  } as const
}
