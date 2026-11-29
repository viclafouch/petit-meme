import { TabBar } from '~/components/layout/tab-bar/tab-bar'
import { useSettledViewportHeight } from '~/hooks/use-settled-viewport-height'
import { ReelsFeed } from './reels-feed'

const VIEWPORT_SETTLE_MS = 250

export const ReelsPage = () => {
  const pageRef = useSettledViewportHeight({
    property: '--reels-viewport-height',
    waitMs: VIEWPORT_SETTLE_MS
  })

  return (
    <div ref={pageRef} className="dark reels-page bg-black text-foreground">
      <main className="relative mx-auto h-(--reels-height) lg:max-w-reels">
        <ReelsFeed />
      </main>
      <TabBar />
    </div>
  )
}
