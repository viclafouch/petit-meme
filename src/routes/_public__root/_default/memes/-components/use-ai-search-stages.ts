import React from 'react'
import {
  AI_SEARCH_STAGE_KEYS,
  AI_SEARCH_STAGE_LINGER_MS,
  AI_SEARCH_STAGE_MAX_DELAY_MS,
  AI_SEARCH_STAGE_MIN_DELAY_MS
} from '~/constants/ai-search'
import { getRandomFloatInRange } from '~/helpers/number'
import { useAdjustStateOnChange } from '~/hooks/use-adjust-state-on-change'
import { useTimeout } from '~/hooks/use-timeout'

export type Stage = {
  key: (typeof AI_SEARCH_STAGE_KEYS)[number]
  status: 'pending' | 'active' | 'completed'
}

type StagesState = {
  isActive: boolean
  stages: readonly Stage[]
  reset: () => void
}

const IDLE_INDEX = -1

const INITIAL_STAGES: readonly Stage[] = AI_SEARCH_STAGE_KEYS.map((key) => {
  return { key, status: 'pending' }
})

const LAST_STAGE_INDEX = INITIAL_STAGES.length - 1

const COMPLETED_INDEX = INITIAL_STAGES.length

const buildStages = (activeIndex: number): readonly Stage[] => {
  return INITIAL_STAGES.map((stage, index) => {
    if (index < activeIndex) {
      return { ...stage, status: 'completed' }
    }

    if (index === activeIndex) {
      return { ...stage, status: 'active' }
    }

    return { ...stage, status: 'pending' }
  })
}

const getRandomStageDelay = () => {
  return getRandomFloatInRange(
    AI_SEARCH_STAGE_MIN_DELAY_MS,
    AI_SEARCH_STAGE_MAX_DELAY_MS
  )
}

export const useAiSearchStages = (isPending: boolean): StagesState => {
  const [activeIndex, setActiveIndex] = React.useState(
    isPending ? 0 : IDLE_INDEX
  )

  useAdjustStateOnChange(isPending, () => {
    if (isPending) {
      setActiveIndex(0)
    } else if (activeIndex === LAST_STAGE_INDEX) {
      setActiveIndex(COMPLETED_INDEX)
    }
  })

  const isAdvancing = activeIndex >= 0 && activeIndex < LAST_STAGE_INDEX
  const isWaitingToComplete = activeIndex === LAST_STAGE_INDEX && !isPending

  useTimeout({
    callback: () => {
      setActiveIndex((previousIndex) => {
        return previousIndex + 1
      })
    },
    delayMs: getRandomStageDelay,
    isEnabled: isAdvancing || isWaitingToComplete,
    resetKey: `${activeIndex}:${isPending}`
  })

  useTimeout({
    callback: () => {
      setActiveIndex(IDLE_INDEX)
    },
    delayMs: AI_SEARCH_STAGE_LINGER_MS,
    isEnabled: activeIndex === COMPLETED_INDEX
  })

  const reset = () => {
    setActiveIndex(IDLE_INDEX)
  }

  const isActive = activeIndex >= 0
  const stages = isActive ? buildStages(activeIndex) : INITIAL_STAGES

  return { isActive, stages, reset }
}
