import { useMatchRoute } from '@tanstack/react-router'
import { useInstallMethod } from '~/components/install/use-install-app'
import { matchCanOfferInstall } from '~/helpers/export-follow-up'
import { useIsCoarsePointer } from '~/hooks/use-is-coarse-pointer'
import { recordInstallOffer, matchWasInstallOffered } from '~/lib/install-app'
import { preloadDialog, useDialogStore } from '~/stores/dialog.store'

export const useExportFollowUp = () => {
  const dialogStore = useDialogStore()
  const matchRoute = useMatchRoute()
  const installMethod = useInstallMethod()
  const isOnPhone = useIsCoarsePointer()
  const isOverFullScreenPlayer = Boolean(matchRoute({ to: '/reels' }))
  const isInstallable = installMethod !== null && installMethod !== 'installed'

  const matchShouldOfferInstall = () => {
    return matchCanOfferInstall({
      isInstallable,
      isOnPhone,
      isOverFullScreenPlayer,
      wasInstallOffered: matchWasInstallOffered()
    })
  }

  const prepareFollowUp = () => {
    if (matchShouldOfferInstall()) {
      void preloadDialog('install-offer')
    }
  }

  const followUp = () => {
    if (dialogStore.state.isOpen || !matchShouldOfferInstall()) {
      return
    }

    recordInstallOffer()
    dialogStore.actions.showDialog('install-offer')
  }

  return { followUp, prepareFollowUp }
}
