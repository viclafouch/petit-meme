import { useMatchRoute } from '@tanstack/react-router'
import { useInstallMethod } from '~/components/install/use-install-app'
import { useIsPremium } from '~/components/premium/use-is-premium'
import {
  type ExportFollowUp,
  resolveExportFollowUp
} from '~/helpers/export-follow-up'
import { useIsCoarsePointer } from '~/hooks/use-is-coarse-pointer'
import { recordInstallOffer, matchWasInstallOffered } from '~/lib/install-app'
import {
  readPremiumReminderSnoozedAt,
  snoozePremiumReminder
} from '~/lib/premium-reminder'
import { preloadDialog, useDialogStore } from '~/stores/dialog.store'

const FOLLOW_UP_DIALOGS = {
  install: 'install-offer',
  premium: 'premium-reminder'
} as const satisfies Record<ExportFollowUp, string>

export const useExportFollowUp = () => {
  const dialogStore = useDialogStore()
  const isPremium = useIsPremium()
  const matchRoute = useMatchRoute()
  const installMethod = useInstallMethod()
  const isOnPhone = useIsCoarsePointer()
  const isOverFullScreenPlayer = Boolean(matchRoute({ to: '/reels' }))
  const isInstallable = installMethod !== null && installMethod !== 'installed'

  const offerInstall = () => {
    recordInstallOffer()
    dialogStore.actions.showDialog('install-offer')
  }

  const offerPremium = () => {
    snoozePremiumReminder()
    dialogStore.actions.showDialog('premium-reminder')
  }

  const resolveFollowUp = () => {
    return resolveExportFollowUp({
      isPremium,
      isInstallable,
      isOnPhone,
      canShowInstallOfferHere: !isOverFullScreenPlayer,
      wasInstallOffered: matchWasInstallOffered(),
      premiumSnoozedAt: readPremiumReminderSnoozedAt(),
      now: Date.now()
    })
  }

  const prepareFollowUp = () => {
    const nextFollowUp = resolveFollowUp()

    if (nextFollowUp !== null) {
      void preloadDialog(FOLLOW_UP_DIALOGS[nextFollowUp])
    }
  }

  const followUp = () => {
    if (dialogStore.state.isOpen) {
      return
    }

    const nextFollowUp = resolveFollowUp()

    if (nextFollowUp === 'install') {
      offerInstall()
    }

    if (nextFollowUp === 'premium') {
      offerPremium()
    }
  }

  return { followUp, prepareFollowUp }
}
