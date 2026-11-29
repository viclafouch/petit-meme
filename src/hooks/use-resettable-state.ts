import React from 'react'
import { useAdjustStateOnChange } from '~/hooks/use-adjust-state-on-change'

export const useResettableState = <TValue>(source: TValue) => {
  const [state, setState] = React.useState(source)

  useAdjustStateOnChange(source, (nextSource) => {
    setState(nextSource)
  })

  return [state, setState] as const
}
