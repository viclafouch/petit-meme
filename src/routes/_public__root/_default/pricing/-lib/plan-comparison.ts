import { FREE_CAPS } from '~/helpers/cap'
import { m } from '~/paraglide/messages'

type PlanAccess = {
  isIncluded: boolean
  note?: string
}

type PlanComparisonRow = {
  label: string
  detail: string
  detailOnFloor?: string
  free: PlanAccess
  premium: PlanAccess
}

export const getPlanComparison = (): PlanComparisonRow[] => {
  const unlimited = { isIncluded: true, note: m.pricing_unlimited() }

  return [
    {
      label: m.pricing_row_exports(),
      detail: m.pricing_row_exports_detail(),
      free: {
        isIncluded: true,
        note: m.pricing_row_exports_free({ cap: FREE_CAPS.export })
      },
      premium: unlimited
    },
    {
      label: m.pricing_row_video(),
      detail: m.pricing_row_video_detail(),
      free: { isIncluded: false },
      premium: { isIncluded: true }
    },
    {
      label: m.pricing_row_sound(),
      detail: m.pricing_row_sound_detail(),
      free: { isIncluded: false },
      premium: { isIncluded: true }
    },
    {
      label: m.pricing_row_bookmarks(),
      detail: m.pricing_row_bookmarks_detail(),
      free: {
        isIncluded: true,
        note: m.pricing_row_bookmarks_free({ cap: FREE_CAPS.bookmark })
      },
      premium: unlimited
    },
    {
      label: m.pricing_row_studio(),
      detail: m.pricing_row_studio_detail(),
      detailOnFloor: m.pricing_row_studio_detail_long(),
      free: {
        isIncluded: true,
        note: m.pricing_row_studio_free({ cap: FREE_CAPS.generation })
      },
      premium: unlimited
    },
    {
      label: m.pricing_row_ai_search(),
      detail: m.pricing_row_ai_search_detail(),
      detailOnFloor: m.pricing_row_ai_search_detail_long(),
      free: {
        isIncluded: true,
        note: m.pricing_row_ai_search_free({ cap: FREE_CAPS.aiSearch })
      },
      premium: unlimited
    }
  ]
}
