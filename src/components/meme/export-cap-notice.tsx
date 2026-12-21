import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useIsPremium } from '~/components/premium/use-is-premium'
import { FREE_CAPS } from '~/helpers/cap'
import { trackPremiumLinkClicked } from '~/lib/premium-analytics'
import { m } from '~/paraglide/messages'
import { getExportCapQueryOpts } from '~/queries/cap'

const EXPORT_SLOTS = Array.from({ length: FREE_CAPS.export }, (_, index) => {
  return index
})

const LOW_REMAINING_COUNT = 1

type GetNoticeTextParams = {
  remaining: number
  isTaken: boolean
}

const getNoticeText = ({ remaining, isTaken }: GetNoticeTextParams) => {
  if (isTaken) {
    return m.export_cap_taken()
  }

  return remaining === 0
    ? m.export_cap_reached({ cap: FREE_CAPS.export })
    : m.export_cap_remaining({ remaining })
}

type ExportCapNoticeProps = {
  memeId: string
  onLeave: () => void
}

export const ExportCapNotice = ({ memeId, onLeave }: ExportCapNoticeProps) => {
  const isPremium = useIsPremium()
  const exportCapQuery = useQuery({
    ...getExportCapQueryOpts(),
    enabled: !isPremium
  })

  if (isPremium || exportCapQuery.data?.isPremium || exportCapQuery.isError) {
    return null
  }

  const remaining = exportCapQuery.data?.remaining ?? FREE_CAPS.export
  const isTaken = exportCapQuery.data?.takenMemeIds.includes(memeId) ?? false

  return (
    <div
      data-pending={exportCapQuery.isPending || undefined}
      className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-1 pt-2 text-xs text-muted-foreground transition-opacity duration-(--duration-fast) data-pending:opacity-0"
    >
      <span className="flex items-center gap-2.5">
        <span aria-hidden="true" className="flex gap-1">
          {EXPORT_SLOTS.map((slot) => {
            return (
              <span
                key={slot}
                data-left={slot < remaining || undefined}
                className="h-1.5 w-3 rounded-full bg-foreground/15 data-left:bg-amber-500"
              />
            )
          })}
        </span>
        {getNoticeText({ remaining, isTaken })}
      </span>
      {remaining <= LOW_REMAINING_COUNT ? (
        <Link
          to="/pricing"
          className="font-semibold text-foreground underline underline-offset-3"
          onClick={() => {
            trackPremiumLinkClicked('export-panel')
            onLeave()
          }}
        >
          {m.export_cap_unlimited()}
        </Link>
      ) : null}
    </div>
  )
}
