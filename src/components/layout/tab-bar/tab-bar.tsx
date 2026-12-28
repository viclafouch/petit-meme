import { Clapperboard, LayoutGrid, Search } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { AccountDrawer } from '~/components/layout/tab-bar/account-drawer'
import { TAB_ITEM_CLASS } from '~/components/layout/tab-bar/tab-item-class'
import { useIsLibraryActive } from '~/components/layout/use-is-library-active'
import { useFocusSearchField } from '~/components/search/use-focus-search-field'
import { ALL_CATEGORY_SLUG } from '~/constants/meme'
import { m } from '~/paraglide/messages'

export const TabBar = () => {
  const isLibraryActive = useIsLibraryActive()
  const focusSearchField = useFocusSearchField()

  return (
    <nav
      data-testid="tab-bar"
      aria-label={m.nav_tabs()}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pr-safe-right pb-safe-bottom pl-safe-left lg:hidden"
    >
      <ul className="grid h-(--tab-bar-height) grid-cols-4">
        <li>
          <Link
            to="/memes/category/$slug"
            params={{ slug: ALL_CATEGORY_SLUG }}
            className={TAB_ITEM_CLASS}
            aria-current={isLibraryActive ? 'page' : undefined}
          >
            <LayoutGrid />
            {m.nav_memes()}
          </Link>
        </li>
        <li>
          <Link to="/reels" className={TAB_ITEM_CLASS}>
            <Clapperboard />
            {m.nav_reels()}
          </Link>
        </li>
        <li>
          <Link
            to="/memes/search"
            search={(previous) => {
              return { query: previous.query }
            }}
            activeOptions={{ includeSearch: false }}
            className={TAB_ITEM_CLASS}
            onClick={focusSearchField}
          >
            <Search />
            {m.nav_search()}
          </Link>
        </li>
        <li>
          <AccountDrawer />
        </li>
      </ul>
    </nav>
  )
}
