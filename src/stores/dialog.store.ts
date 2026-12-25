import React from 'react'
import { createStoreContext, type Store } from '@tanstack/react-store'
import type { WithDialog } from '~/@types/dialog'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { lazyComponent } from '~/lib/lazy-component'

const preloadDialogPopup = async () => {
  const { DialogContent } = await import('~/components/animate-ui/base/dialog')

  return DialogContent.preload()
}

const lazyDialog = <TProps extends object>(
  loadDialog: () => Promise<React.ComponentType<TProps>>
) => {
  return lazyComponent(async () => {
    const [Dialog] = await Promise.all([loadDialog(), preloadDialogPopup()])

    return Dialog
  })
}

const DIALOGS = {
  auth: lazyDialog(async () => {
    const { AuthDialog } = await import('~/components/auth/auth-dialog')

    return AuthDialog
  }),
  'install-app': lazyDialog(async () => {
    const { InstallAppDialog } =
      await import('~/components/install/install-app-dialog')

    return InstallAppDialog
  }),
  'install-offer': lazyDialog(async () => {
    const { InstallOfferDialog } =
      await import('~/components/install/install-offer-dialog')

    return InstallOfferDialog
  }),
  'audio-upsell': lazyDialog(async () => {
    const { AudioUpsellDialog } =
      await import('~/components/premium/audio-upsell-dialog')

    return AudioUpsellDialog
  }),
  'ai-search-upsell': lazyDialog(async () => {
    const { AiSearchUpsellDialog } =
      await import('~/components/premium/ai-search-upsell-dialog')

    return AiSearchUpsellDialog
  }),
  'studio-upsell': lazyDialog(async () => {
    const { StudioUpsellDialog } =
      await import('~/components/premium/studio-upsell-dialog')

    return StudioUpsellDialog
  }),
  'bookmark-upsell': lazyDialog(async () => {
    const { BookmarkUpsellDialog } =
      await import('~/components/premium/bookmark-upsell-dialog')

    return BookmarkUpsellDialog
  }),
  'export-upsell': lazyDialog(async () => {
    const { ExportUpsellDialog } =
      await import('~/components/premium/export-upsell-dialog')

    return ExportUpsellDialog
  }),
  'premium-reminder': lazyDialog(async () => {
    const { PremiumReminderDialog } =
      await import('~/components/premium/premium-reminder-dialog')

    return PremiumReminderDialog
  })
}

type Dialogs = typeof DIALOGS

type DialogKey = keyof Dialogs

type DefaultDialogProps = keyof WithDialog

type DialogPropsMap = {
  [TKey in DialogKey]: Omit<
    React.ComponentProps<Dialogs[TKey]>,
    DefaultDialogProps
  >
}

type DialogPropsArgs<TKey extends DialogKey> =
  Partial<DialogPropsMap[TKey]> extends DialogPropsMap[TKey]
    ? []
    : [props: DialogPropsMap[TKey]]

type DialogComponentMap = {
  [TKey in DialogKey]: React.ComponentType<WithDialog<DialogPropsMap[TKey]>>
}

const DIALOG_COMPONENTS: DialogComponentMap = DIALOGS

type GateDialogParams<TUpsellDialog extends DialogKey> = {
  isSignedIn: boolean
  isCapReached: boolean
  upsellDialog: TUpsellDialog
}

export const resolveGateDialog = <TUpsellDialog extends DialogKey>({
  isSignedIn,
  isCapReached,
  upsellDialog
}: GateDialogParams<TUpsellDialog>) => {
  if (!isSignedIn) {
    return 'auth'
  }

  return isCapReached ? upsellDialog : null
}

export const preloadDialog = async (name: DialogKey) => {
  await DIALOGS[name].preload()
}

export const matchDialogLoads = async (name: DialogKey) => {
  try {
    await preloadDialog(name)

    return true
  } catch {
    return false
  }
}

export const dialogIntent = (name: DialogKey | null) => {
  return preloadOnIntent(async () => {
    if (name !== null) {
      await preloadDialog(name)
    }
  })
}

type RenderDialog = (dialogState: WithDialog) => React.ReactNode

type DialogState = {
  renderDialog: RenderDialog | null
  isOpen: boolean
}

export const INITIAL_DIALOG_STATE: DialogState = {
  renderDialog: null,
  isOpen: false
}

export const createDialogActions = ({
  setState
}: Pick<Store<DialogState>, 'setState'>) => {
  return {
    forceCloseDialog: () => {
      setState(() => {
        return INITIAL_DIALOG_STATE
      })
    },
    closeDialog: () => {
      setState((prev) => {
        return { ...prev, isOpen: false }
      })
    },
    showDialog: <TKey extends DialogKey>(
      name: TKey,
      ...[props]: DialogPropsArgs<TKey>
    ) => {
      void matchDialogLoads(name)
      setState(() => {
        return {
          renderDialog: (dialogState) => {
            return React.createElement(
              DIALOG_COMPONENTS[name],
              Object.assign(dialogState, props)
            )
          },
          isOpen: true
        }
      })
    }
  }
}

type DialogStore = Store<DialogState, ReturnType<typeof createDialogActions>>

export const {
  StoreProvider: DialogStoreProvider,
  useStoreContext: useDialogStore
} = createStoreContext<DialogStore>()
