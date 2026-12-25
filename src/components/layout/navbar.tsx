import React from 'react'
import { User } from 'lucide-react'
import { Link, useRouteContext } from '@tanstack/react-router'
import { LazyScrollFadeFallback } from '~/components/animate-ui/lazy-scroll-fade-fallback'
import { ThemeSwitcher } from '~/components/animate-ui/theme-switcher'
import { LanguageSwitcher } from '~/components/layout/language-switcher'
import { useIsLibraryActive } from '~/components/layout/use-is-library-active'
import { UserDropdown } from '~/components/layout/user-dropdown'
import { PremiumNavButton } from '~/components/premium/premium-nav-button'
import { NavbarSearch } from '~/components/search/navbar-search'
import { Button } from '~/components/ui/button'
import { SMALL_LOGO_PATH } from '~/constants/branding'
import { SCROLL_TIMELINE_SUPPORT } from '~/constants/media-query'
import { ALL_CATEGORY_SLUG } from '~/constants/meme'
import { useNeedsCssFallback } from '~/hooks/use-needs-css-fallback'
import { m } from '~/paraglide/messages'
import { dialogIntent, useDialogStore } from '~/stores/dialog.store'

const NAVBAR_SCROLL_FADE_RANGE = 180

const NAVBAR_BACKDROP_CLASS_NAME =
  'navbar-scroll-fade absolute inset-0 bg-background'

const NAVBAR_LINK_CLASS_NAME =
  'flex h-9 items-center whitespace-nowrap rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors focus-visible:focus-ring mouse:hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground'

const NavigationLinks = () => {
  const isLibraryActive = useIsLibraryActive()

  return (
    <nav className="max-lg:hidden" aria-label={m.nav_menu()}>
      <ul className="flex gap-1">
        <li>
          <Link
            to="/memes/category/$slug"
            params={{ slug: ALL_CATEGORY_SLUG }}
            preload="viewport"
            className={NAVBAR_LINK_CLASS_NAME}
            data-status={isLibraryActive ? 'active' : undefined}
            aria-current={isLibraryActive ? 'page' : undefined}
          >
            {m.nav_memes()}
          </Link>
        </li>
        <li>
          <Link to="/app" preload="intent" className={NAVBAR_LINK_CLASS_NAME}>
            {m.nav_app()}
          </Link>
        </li>
      </ul>
    </nav>
  )
}

const toNavbarBackdropOpacity = (scrollY: number) => {
  return Math.min(Math.max(scrollY / NAVBAR_SCROLL_FADE_RANGE, 0), 1)
}

const NavbarBackdrop = () => {
  return <div className={NAVBAR_BACKDROP_CLASS_NAME} aria-hidden="true" />
}

const AccountAction = () => {
  const dialogStore = useDialogStore()
  const { user } = useRouteContext({ from: '__root__' })

  if (user) {
    return <UserDropdown user={user} />
  }

  return (
    <Button
      onClick={(event) => {
        event.preventDefault()
        dialogStore.actions.showDialog('auth')
      }}
      {...dialogIntent('auth')}
      variant="default"
      size="lg"
    >
      <User aria-hidden="true" />
      {m.nav_sign_in()}
    </Button>
  )
}

type NavbarProps = {
  isHomePage: boolean
  isSolidOnPhone: boolean
}

export const Navbar = ({ isHomePage, isSolidOnPhone }: NavbarProps) => {
  const needsFallback = useNeedsCssFallback(SCROLL_TIMELINE_SUPPORT)

  return (
    <header className="relative h-(--navbar-height) pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]">
      {isSolidOnPhone ? (
        <div
          className="absolute inset-0 bg-background lg:hidden"
          aria-hidden="true"
        />
      ) : null}
      {needsFallback ? (
        <React.Suspense fallback={<NavbarBackdrop />}>
          <LazyScrollFadeFallback
            className={NAVBAR_BACKDROP_CLASS_NAME}
            toOpacity={toNavbarBackdropOpacity}
          />
        </React.Suspense>
      ) : (
        <NavbarBackdrop />
      )}
      <div className="relative container-wide flex h-full items-center justify-between gap-3 lg:gap-6">
        <div className="flex min-w-max shrink-0 items-center gap-4 lg:flex-1">
          <Link
            to="/"
            className="grid size-10 shrink-0 place-items-center rounded-full transition-colors focus-visible:focus-ring mouse:hover:bg-accent"
            aria-label={m.common_logo_alt()}
          >
            <img
              src={SMALL_LOGO_PATH}
              alt=""
              width={28}
              height={28}
              decoding="async"
            />
          </Link>
          <NavigationLinks />
        </div>
        <div className="flex min-w-0 flex-[0_1_40rem] justify-center max-lg:hidden">
          <NavbarSearch />
        </div>
        <div className="flex min-w-max shrink-0 items-center justify-end gap-2 lg:flex-1 lg:gap-3">
          {isHomePage ? null : (
            <div className="max-lg:hidden">
              <PremiumNavButton />
            </div>
          )}
          <LanguageSwitcher />
          <ThemeSwitcher className="max-lg:hidden" />
          <div className="max-lg:hidden">
            <AccountAction />
          </div>
        </div>
      </div>
    </header>
  )
}
