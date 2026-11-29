import { useSelector } from '@tanstack/react-store'
import { useAdjustStateOnRise } from '~/hooks/use-adjust-state-on-rise'
import { useDialogStore } from '~/stores/dialog.store'

export const useCloseWhenDialogOpens = (close: () => void) => {
  const dialogStore = useDialogStore()
  const isDialogOpen = useSelector(dialogStore, (state) => {
    return state.isOpen
  })

  useAdjustStateOnRise(isDialogOpen, close)
}
