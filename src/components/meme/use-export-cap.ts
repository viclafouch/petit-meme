import { matchIsExportCapError } from '~/helpers/error'
import { snoozePremiumReminder } from '~/lib/premium-reminder'
import { useDialogStore } from '~/stores/dialog.store'

export const useExportCap = () => {
  const dialogStore = useDialogStore()

  return {
    inviteWhenCapReached: (error: unknown) => {
      if (!matchIsExportCapError(error)) {
        return false
      }

      snoozePremiumReminder()
      dialogStore.actions.showDialog('export-upsell')

      return true
    }
  }
}
