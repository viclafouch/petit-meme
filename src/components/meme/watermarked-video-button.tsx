import type React from 'react'
import { Download, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation } from '@tanstack/react-query'
import { useExportCap } from '~/components/meme/use-export-cap'
import { LoadingSpinner } from '~/components/ui/spinner'
import type { MemeExportMode, MemeExportSource } from '~/constants/meme'
import { getErrorMessage } from '~/helpers/error'
import type { InsightsTracking } from '~/lib/algolia-insights'
import { exportMeme, type ExportableMeme } from '~/lib/meme-export'
import { captureWithFeature } from '~/lib/sentry'
import { m } from '~/paraglide/messages'

type WatermarkedVideoButtonProps = {
  meme: ExportableMeme
  mode: MemeExportMode
  source: MemeExportSource
  tracking: InsightsTracking
  label: string
  onExported: () => void
}

const MODE_ICONS = {
  download: Download,
  share: Share2
} as const satisfies Record<MemeExportMode, React.ElementType>

export const WatermarkedVideoButton = ({
  meme,
  mode,
  source,
  tracking,
  label,
  onExported
}: WatermarkedVideoButtonProps) => {
  const { inviteWhenCapReached } = useExportCap()
  const exportMutation = useMutation({
    mutationFn: () => {
      return exportMeme({ meme, mode, format: 'mp4', source, tracking })
    },
    onSuccess: (wasExported) => {
      if (wasExported) {
        onExported()
      }
    },
    onError: (error) => {
      if (inviteWhenCapReached(error)) {
        return
      }

      toast.error(getErrorMessage(error))
      captureWithFeature(error, mode)
    }
  })

  const ModeIcon = MODE_ICONS[mode]

  return (
    <>
      <button
        type="button"
        className="pill min-h-12 w-full text-base"
        disabled={exportMutation.isPending}
        onClick={() => {
          exportMutation.mutate()
        }}
        aria-busy={exportMutation.isPending}
      >
        {exportMutation.isPending ? (
          <LoadingSpinner aria-hidden="true" />
        ) : (
          <ModeIcon />
        )}
        {label}
      </button>
      {exportMutation.isPending ? (
        <output className="sr-only">{m.common_loading()}</output>
      ) : null}
    </>
  )
}
