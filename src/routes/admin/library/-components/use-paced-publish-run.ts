import React from 'react'
import { useTimeout } from '~/hooks/use-timeout'
import {
  getPublishRunTarget,
  pacePublishRun,
  type MemePublishRun
} from '~/routes/admin/library/-lib/publish-run'

const STEP_REVEAL_MS = 450

export const usePacedPublishRun = (run: MemePublishRun) => {
  const [revealedCount, setRevealedCount] = React.useState(0)
  const target = getPublishRunTarget(run)

  useTimeout({
    callback: () => {
      setRevealedCount((count) => {
        return count + 1
      })
    },
    delayMs: STEP_REVEAL_MS,
    isEnabled: revealedCount < target,
    resetKey: `${revealedCount}/${target}`
  })

  return pacePublishRun(run, revealedCount)
}
