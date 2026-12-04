import { lazyComponent } from '~/lib/lazy-component'

export const LazyMemeExportDrawerBody = lazyComponent(async () => {
  const { MemeExportDrawerBody } = await import('./meme-export-panel-body')

  return MemeExportDrawerBody
})

export const LazyMemeExportPopoverBody = lazyComponent(async () => {
  const { MemeExportPopoverBody } = await import('./meme-export-panel-body')

  return MemeExportPopoverBody
})
