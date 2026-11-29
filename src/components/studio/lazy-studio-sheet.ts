import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'

export const LazyStudioSheet = lazyComponent(async () => {
  const { StudioSheet } = await import('~/components/studio/studio-sheet')

  return StudioSheet
})

export const studioSheetIntent = preloadOnIntent(LazyStudioSheet.preload)
