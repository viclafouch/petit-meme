import React from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { useExportFollowUp } from '~/components/meme/use-export-follow-up'
import type {
  CaptionRender,
  RenderedFile
} from '~/components/studio/use-caption-render'
import { type AppErrorCode, getAppErrorCode } from '~/constants/error'
import type { MemeExportMode } from '~/constants/meme'
import { STUDIO_CELEBRATION_MS } from '~/constants/studio'
import { getErrorMessage } from '~/helpers/error'
import { useChangeEffect } from '~/hooks/use-change-effect'
import { useTimeout } from '~/hooks/use-timeout'
import { deliverMemeBlob } from '~/lib/meme-export'
import { m } from '~/paraglide/messages'
import { getGenerationQuotaQueryOpts } from '~/queries/studio'
import { createGeneration } from '~/server/studio/studio.functions'
import {
  dialogIntent,
  resolveGateDialog,
  useDialogStore
} from '~/stores/dialog.store'

const COMPLETE_HOLD_MS = 320

export type ExportCompletion = {
  id: number
  mode: MemeExportMode
  isVisible: boolean
}

const matchIsActivationError = (error: unknown) => {
  return error instanceof DOMException && error.name === 'NotAllowedError'
}

const EXPORT_GUARD_ERROR_CODES = new Set<AppErrorCode>([
  'EXPORT_BUDGET_SPENT',
  'EXPORT_SIGN_IN_REQUIRED',
  'EXPORT_UNVERIFIED'
])

const buildRenderFailureMessage = (error: unknown) => {
  const code = getAppErrorCode(error)

  if (code === 'RATE_LIMITED') {
    return m.studio_rate_limited()
  }

  if (code !== undefined && EXPORT_GUARD_ERROR_CODES.has(code)) {
    return getErrorMessage(error)
  }

  return m.studio_render_failed()
}

const wait = (milliseconds: number) => {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds)
  })
}

type RenderThenDeliverParams = {
  mode: MemeExportMode
  renderNow: () => Promise<RenderedFile>
  deliver: (rendered: RenderedFile, mode: MemeExportMode) => Promise<void>
  onRendered: () => void
  onShareAwaitingTap: (key: RenderedFile['key']) => void
}

const renderThenDeliver = async ({
  mode,
  renderNow,
  deliver,
  onRendered,
  onShareAwaitingTap
}: RenderThenDeliverParams) => {
  try {
    const rendered = await renderNow()

    onRendered()
    await wait(COMPLETE_HOLD_MS)

    try {
      await deliver(rendered, mode)
    } catch (error) {
      if (mode === 'download' || !matchIsActivationError(error)) {
        throw error
      }

      onShareAwaitingTap(rendered.key)
    }
  } catch (error) {
    toast.error(buildRenderFailureMessage(error))
  }
}

type UseStudioExportParams = {
  title: string
  memeId: string
  isSignedIn: boolean
  isQuotaReached: boolean | null
  render: CaptionRender
}

export const useStudioExport = ({
  title,
  memeId,
  isSignedIn,
  isQuotaReached,
  render
}: UseStudioExportParams) => {
  const dialogStore = useDialogStore()
  const queryClient = useQueryClient()
  const { followUp, prepareFollowUp } = useExportFollowUp()
  const [pendingMode, setPendingMode] = React.useState<MemeExportMode | null>(
    null
  )
  const [isCompleting, setIsCompleting] = React.useState(false)
  const [shareKeyAwaitingTap, setShareKeyAwaitingTap] = React.useState<
    string | null
  >(null)
  const [completion, setCompletion] = React.useState<ExportCompletion | null>(
    null
  )
  const isFollowUpOwedRef = React.useRef(false)
  const { file } = render
  const celebratedId = completion?.isVisible ? completion.id : null

  const settleFollowUp = React.useEffectEvent(() => {
    if (!isFollowUpOwedRef.current) {
      return
    }

    isFollowUpOwedRef.current = false
    followUp()
  })

  useChangeEffect(celebratedId, (nextCelebratedId) => {
    if (nextCelebratedId === null) {
      settleFollowUp()
    }
  })

  React.useEffect(() => {
    return () => {
      settleFollowUp()
    }
  }, [])

  useTimeout({
    callback: (armedId) => {
      setCompletion((previous) => {
        return previous !== null && previous.id === armedId
          ? { ...previous, isVisible: false }
          : previous
      })
    },
    delayMs: STUDIO_CELEBRATION_MS,
    isEnabled: celebratedId !== null,
    resetKey: celebratedId
  })

  const recordGeneration = async () => {
    await Promise.allSettled([createGeneration({ data: { memeId } })])
    await queryClient.invalidateQueries(getGenerationQuotaQueryOpts())
  }

  const deliver = async (rendered: RenderedFile, mode: MemeExportMode) => {
    const deliveredMode = await deliverMemeBlob({
      blob: rendered.blob,
      title,
      mode,
      format: 'mp4',
      shareErrors: 'throw'
    })

    if (deliveredMode === null) {
      return
    }

    setCompletion((previous) => {
      return {
        id: (previous?.id ?? 0) + 1,
        mode: deliveredMode,
        isVisible: true
      }
    })
    isFollowUpOwedRef.current = true
    prepareFollowUp()
    void recordGeneration()
  }

  const deliverReadyFile = async (
    rendered: RenderedFile,
    mode: MemeExportMode
  ) => {
    try {
      await deliver(rendered, mode)
      setShareKeyAwaitingTap(null)
    } catch (error) {
      if (!matchIsActivationError(error)) {
        toast.error(m.studio_share_failed())
      }
    }
  }

  const deliverAfterRender = async (mode: MemeExportMode) => {
    setPendingMode(mode)
    await renderThenDeliver({
      mode,
      renderNow: render.renderNow,
      deliver,
      onRendered: () => {
        setIsCompleting(true)
      },
      onShareAwaitingTap: setShareKeyAwaitingTap
    })
    setPendingMode(null)
    setIsCompleting(false)
  }

  const deliverOnceQuotaKnown = async (mode: MemeExportMode) => {
    try {
      const quota = await queryClient.query(getGenerationQuotaQueryOpts())

      if (quota.isReached) {
        dialogStore.actions.showDialog('studio-upsell')

        return
      }
    } catch {
      toast.error(m.studio_render_failed())

      return
    }

    await deliverAfterRender(mode)
  }

  const blockingDialog = resolveGateDialog({
    isSignedIn,
    isCapReached: isQuotaReached === true,
    upsellDialog: 'studio-upsell'
  })

  const exportVideo = (mode: MemeExportMode) => {
    if (blockingDialog !== null) {
      dialogStore.actions.showDialog(blockingDialog)

      return
    }

    if (isQuotaReached === null) {
      void deliverOnceQuotaKnown(mode)

      return
    }

    if (file === null) {
      void deliverAfterRender(mode)
    } else {
      void deliverReadyFile(file, mode)
    }
  }

  return {
    completion,
    dismissCompletion: () => {
      setCompletion((previous) => {
        return previous?.isVisible
          ? { ...previous, isVisible: false }
          : previous
      })
    },
    exportIntent: dialogIntent(blockingDialog),
    pendingMode,
    isCompleting,
    isShareAwaitingTap: file !== null && shareKeyAwaitingTap === file.key,
    share: () => {
      exportVideo('share')
    },
    download: () => {
      exportVideo('download')
    }
  }
}
