import { matchIsExportCapError } from '~/helpers/error'
import { useDialogStore } from '~/stores/dialog.store'

export const useExportCap = () => {
  const dialogStore = useDialogStore()

  return {
    inviteWhenCapReached: (error: unknown) => {
      if (!matchIsExportCapError(error)) {
        return false
      }

      dialogStore.actions.showDialog('export-upsell')

      return true
    }
  }
}
