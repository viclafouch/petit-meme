import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'

export const LazyFileForm = lazyComponent(async () => {
  const { FileForm } = await import('~/routes/admin/-components/file-form')

  return FileForm
})

export const fileFormIntent = preloadOnIntent(LazyFileForm.preload)
