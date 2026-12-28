import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'

export const LazyApproveTweetDialog = lazyComponent(async () => {
  const { ApproveTweetDialog } =
    await import('~/routes/admin/proposals/-components/approve-tweet-dialog')

  return ApproveTweetDialog
})

export const approveTweetIntent = preloadOnIntent(
  LazyApproveTweetDialog.preload
)
