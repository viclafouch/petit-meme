import React from 'react'
import { useAdjustStateOnRise } from '~/hooks/use-adjust-state-on-rise'

export const useActivationCount = (isActive: boolean) => {
  const [activationCount, setActivationCount] = React.useState(0)

  useAdjustStateOnRise(isActive, () => {
    setActivationCount((count) => {
      return count + 1
    })
  })

  return activationCount
}
