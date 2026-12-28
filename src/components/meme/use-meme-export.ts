import { useMutation } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { useExportCap } from '~/components/meme/use-export-cap'
import { useExportFollowUp } from '~/components/meme/use-export-follow-up'
import { useIsPremium } from '~/components/premium/use-is-premium'
import type { MemeDerivedFormat } from '~/constants/bunny'
import type { MemeExportMode, MemeWithVideo } from '~/constants/meme'
import { matchIsExportCapError } from '~/helpers/error'
import { matchIsFormatLocked } from '~/helpers/premium'
import type { InsightsTracking } from '~/lib/algolia-insights'
import { exportMeme, type ExportableMeme } from '~/lib/meme-export'
import { captureWithFeature } from '~/lib/sentry'
import { toastPromise } from '~/lib/toast'
import { m } from '~/paraglide/messages'
import { useDialogStore } from '~/stores/dialog.store'

type UseMemeExportParams = {
  mode: MemeExportMode
  queryID?: string
}

type MemeExportRequest = {
  meme: ExportableMeme
  format: MemeDerivedFormat
}

const settleExportCapRefusal = async (filePromise: Promise<Blob>) => {
  try {
    await filePromise
  } catch (error) {
    if (!matchIsExportCapError(error)) {
      throw error
    }
  }
}

const useMemeExport = ({ mode, queryID }: UseMemeExportParams) => {
  const dialogStore = useDialogStore()
  const { user } = useRouteContext({ from: '__root__' })
  const isPremium = useIsPremium()
  const { followUp, prepareFollowUp } = useExportFollowUp()
  const { inviteWhenCapReached } = useExportCap()
  const tracking = {
    queryID,
    authenticatedUserToken: user?.id
  } satisfies InsightsTracking

  const exportMutation = useMutation({
    mutationFn: ({ meme, format }: MemeExportRequest) => {
      return exportMeme({
        meme,
        mode,
        format,
        tracking,
        onFileRequested: (filePromise) => {
          void toastPromise(settleExportCapRefusal(filePromise), {
            loading: m.common_loading()
          })
        }
      })
    },
    onMutate: () => {
      prepareFollowUp()
    },
    onSuccess: (wasExported) => {
      if (wasExported) {
        followUp()
      }
    },
    onError: (error) => {
      if (inviteWhenCapReached(error)) {
        return
      }

      captureWithFeature(error, mode)
    }
  })

  const trigger = (meme: ExportableMeme, format: MemeDerivedFormat) => {
    if (exportMutation.isPending) {
      return
    }

    if (matchIsFormatLocked(format, isPremium)) {
      dialogStore.actions.showDialog('audio-upsell', { meme, mode, tracking })

      return
    }

    exportMutation.mutate({ meme, format })
  }

  const inviteToRemoveWatermark = (meme: MemeWithVideo) => {
    dialogStore.actions.showDialog('watermark-upsell', { meme, mode, tracking })
  }

  return {
    trigger,
    inviteToRemoveWatermark,
    isPending: exportMutation.isPending
  }
}

export const useMemeExports = ({
  queryID
}: Pick<UseMemeExportParams, 'queryID'> = {}) => {
  const share = useMemeExport({ mode: 'share', queryID })
  const download = useMemeExport({ mode: 'download', queryID })

  const trigger = (
    mode: MemeExportMode,
    meme: ExportableMeme,
    format: MemeDerivedFormat
  ) => {
    const exportMutation = mode === 'share' ? share : download

    exportMutation.trigger(meme, format)
  }

  return { share, download, trigger }
}
