import { CircleUser } from 'lucide-react'
import { useMatchRoute, useRouteContext } from '@tanstack/react-router'
import { accountDrawerHandle } from '~/components/layout/tab-bar/account-drawer-handle'
import { TAB_ITEM_CLASS } from '~/components/layout/tab-bar/tab-item-class'
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger
} from '~/components/ui/drawer'
import { UserAvatar } from '~/components/user/user-avatar'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { useActionAfterClose } from '~/hooks/use-action-after-close'
import { lazyComponent } from '~/lib/lazy-component'
import { m } from '~/paraglide/messages'
import { useCookieConsentStore } from '~/stores/cookie-consent.store'
import { useDialogStore } from '~/stores/dialog.store'

const LazyAccountDrawerBody = lazyComponent(async () => {
  const { AccountDrawerBody } = await import('./account-drawer-body')

  return AccountDrawerBody
})

export const AccountDrawer = () => {
  const { user } = useRouteContext({ from: '__root__' })
  const dialogStore = useDialogStore()
  const matchRoute = useMatchRoute()
  const { openSettings } = useCookieConsentStore().actions
  const { runAfterClose, handleOpenChangeComplete } = useActionAfterClose()

  const installAfterClose = (install: () => Promise<void>) => {
    runAfterClose(() => {
      void install()
    })
  }

  const isAccountPage = Boolean(matchRoute({ to: '/settings' }))

  return (
    <Drawer
      handle={accountDrawerHandle}
      showSwipeHandle
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <DrawerTrigger
        data-current={isAccountPage ? '' : undefined}
        className={TAB_ITEM_CLASS}
        {...preloadOnIntent(LazyAccountDrawerBody.preload)}
      >
        {user ? (
          <span aria-hidden="true">
            <UserAvatar
              name={user.name}
              image={user.image}
              email={user.email}
              size="sm"
              shape="circle"
            />
          </span>
        ) : (
          <CircleUser aria-hidden="true" />
        )}
        {m.nav_account()}
      </DrawerTrigger>
      <DrawerContent>
        <DrawerTitle className="sr-only">{m.nav_account()}</DrawerTitle>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          <LazyAccountDrawerBody
            user={user}
            onInstall={installAfterClose}
            onSignIn={() => {
              runAfterClose(() => {
                dialogStore.actions.showDialog('auth')
              })
            }}
            onManageCookies={() => {
              runAfterClose(openSettings)
            }}
          />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
