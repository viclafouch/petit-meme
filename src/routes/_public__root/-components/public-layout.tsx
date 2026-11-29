import React from 'react'
import {
  getRouteApi,
  Outlet,
  useMatch,
  useMatches,
  useMatchRoute
} from '@tanstack/react-router'
import { StarsBackground } from '~/components/animate-ui/backgrounds/stars'
import { SentryFeedbackWidget } from '~/components/app/sentry-feedback-widget'
import { Navbar } from '~/components/layout/navbar'
import { SiteBanners } from '~/components/layout/site-banners'
import { TabBar } from '~/components/layout/tab-bar/tab-bar'
import { StudioSheetHost } from '~/components/studio/studio-sheet-host'
import { useIsStudioOpen } from '~/components/studio/use-studio-history'
import { lazyComponent } from '~/lib/lazy-component'
import { m } from '~/paraglide/messages'

const publicRouteApi = getRouteApi('/_public__root')

const Footer = lazyComponent(async () => {
  const footerModule = await import('~/components/layout/footer')

  return footerModule.Footer
})

export const PublicLayout = () => {
  const { _suggestedLocale, _announcementDismissed } =
    publicRouteApi.useLoaderData()
  const matchRoute = useMatchRoute()
  const isHomePage = matchRoute({ to: '/' }) !== false
  const memePageMatch = useMatch({
    from: '/_public__root/memes/$memeId',
    shouldThrow: false
  })
  const isStudioOpen = useIsStudioOpen()
  const auroraScene = useMatches({
    select: (matches) => {
      return (
        matches.findLast((match) => {
          return match.staticData.auroraScene !== undefined
        })?.staticData.auroraScene ?? 'page'
      )
    }
  })

  return (
    <StarsBackground auroraScene={auroraScene}>
      <div
        data-public-shell
        className="z-10 relative min-h-dvh flex flex-col pt-[env(safe-area-inset-top,0px)] pb-(--tab-bar-space)"
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:z-60 focus:top-4 focus:left-4 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:text-sm focus:font-medium"
        >
          {m.common_skip_to_content()}
        </a>
        <SiteBanners
          suggestedLocale={_suggestedLocale}
          isAnnouncementInitiallyDismissed={_announcementDismissed}
        />
        <div
          data-public-navbar
          className="sticky top-[env(safe-area-inset-top,0px)] z-50"
        >
          <Navbar
            isHomePage={isHomePage}
            isSolidOnPhone={memePageMatch !== undefined}
          />
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 flex-col outline-none"
        >
          <Outlet />
        </main>
        <React.Suspense fallback={null}>
          <Footer className={isHomePage ? undefined : 'max-lg:hidden'} />
        </React.Suspense>
      </div>
      <TabBar />
      <StudioSheetHost />
      {isStudioOpen ? null : <SentryFeedbackWidget />}
    </StarsBackground>
  )
}
