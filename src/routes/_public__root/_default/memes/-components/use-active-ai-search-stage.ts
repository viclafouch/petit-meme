import React from 'react'
import {
  AI_SEARCH_STAGE_DURATION_MS,
  AI_SEARCH_STAGE_KEYS,
  AI_SEARCH_WAIT_DELAY_MS
} from '~/constants/ai-search'
import { useAdjustStateOnChange } from '~/hooks/use-adjust-state-on-change'
import { useTimeout } from '~/hooks/use-timeout'

const LAST_STAGE_INDEX = AI_SEARCH_STAGE_KEYS.length - 1

export const useActiveAiSearchStage = (isPending: boolean) => {
  const [stageIndex, setStageIndex] = React.useState<number | null>(null)

  useAdjustStateOnChange(isPending, () => {
    setStageIndex(null)
  })

  useTimeout({
    callback: () => {
      setStageIndex((previousIndex) => {
        return previousIndex === null ? 0 : previousIndex + 1
      })
    },
    delayMs:
      stageIndex === null
        ? AI_SEARCH_WAIT_DELAY_MS
        : AI_SEARCH_STAGE_DURATION_MS,
    isEnabled: isPending && stageIndex !== LAST_STAGE_INDEX,
    resetKey: stageIndex
  })

  return isPending ? stageIndex : null
}
