import React from 'react'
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
import { matchDialogLoads, useDialogStore } from '~/stores/dialog.store'

const FOLLOW_UP_DIALOGS = {
  install: 'install-offer',
  premium: 'premium-reminder'
} as const satisfies Record<ExportFollowUp, string>

type PreparedFollowUp = {
  name: ExportFollowUp
  isLoaded: Promise<boolean>
}

export const useExportFollowUp = () => {
  const dialogStore = useDialogStore()
  const isPremium = useIsPremium()
  const preparedFollowUpRef = React.useRef<PreparedFollowUp | null>(null)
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

    preparedFollowUpRef.current =
      nextFollowUp === null
        ? null
        : {
            name: nextFollowUp,
            isLoaded: matchDialogLoads(FOLLOW_UP_DIALOGS[nextFollowUp])
          }
  }

  const followUp = async () => {
    const preparedFollowUp = preparedFollowUpRef.current

    if (
      preparedFollowUp === null ||
      !(await preparedFollowUp.isLoaded) ||
      dialogStore.state.isOpen ||
      preparedFollowUp.name !== resolveFollowUp()
    ) {
      return
    }

    if (preparedFollowUp.name === 'install') {
      offerInstall()
    } else {
      offerPremium()
    }
  }

  return { followUp, prepareFollowUp }
}
