import { lazyComponent } from '~/lib/lazy-component'

export const LazyScrollFadeFallback = lazyComponent(async () => {
  const { ScrollFadeFallback } = await import('./scroll-fade-fallback')

  return ScrollFadeFallback
})
