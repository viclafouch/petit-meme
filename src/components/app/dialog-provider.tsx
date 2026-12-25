import React from 'react'
import { CatchBoundary, ClientOnly } from '@tanstack/react-router'
import { useCreateStore, useSelector } from '@tanstack/react-store'
import { OverlaySpinner } from '~/components/ui/overlay-spinner'
import { captureException } from '~/lib/sentry'
import {
  createDialogActions,
  DialogStoreProvider,
  INITIAL_DIALOG_STATE,
  useDialogStore
} from '~/stores/dialog.store'

const FailedDialog = () => {
  return null
}

type DialogProviderProps = {
  children: React.ReactNode
}

export const DialogOutlet = () => {
  const dialogStore = useDialogStore()
  const { renderDialog, isOpen } = useSelector(dialogStore)
  const { closeDialog, forceCloseDialog } = dialogStore.actions

  return (
    <ClientOnly>
      <CatchBoundary
        getResetKey={() => {
          return renderDialog === null ? 'closed' : 'shown'
        }}
        errorComponent={FailedDialog}
        onCatch={(error) => {
          captureException(error)
          forceCloseDialog()
        }}
      >
        {renderDialog === null ? null : (
          <React.Suspense
            fallback={
              <OverlaySpinner
                onClick={() => {
                  forceCloseDialog()
                }}
              />
            }
          >
            {renderDialog({ open: isOpen, onOpenChange: closeDialog })}
          </React.Suspense>
        )}
      </CatchBoundary>
    </ClientOnly>
  )
}

export const DialogProvider = ({ children }: DialogProviderProps) => {
  const dialogStore = useCreateStore(INITIAL_DIALOG_STATE, createDialogActions)

  return (
    <DialogStoreProvider value={dialogStore}>{children}</DialogStoreProvider>
  )
}
