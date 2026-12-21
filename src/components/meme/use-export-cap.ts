import { useQueryClient } from '@tanstack/react-query'
import { matchIsExportCapError } from '~/helpers/error'
import { snoozePremiumReminder } from '~/lib/premium-reminder'
import { getExportCapQueryOpts } from '~/queries/cap'
import { useDialogStore } from '~/stores/dialog.store'

export const useExportCap = () => {
  const dialogStore = useDialogStore()
  const queryClient = useQueryClient()

  return {
    refreshExportCap: () => {
      void queryClient.invalidateQueries({
        queryKey: getExportCapQueryOpts.all
      })
    },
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
