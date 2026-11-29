import React from 'react'

type AdjustOwnState<TValue> = (value: TValue, previousValue: TValue) => void

export const useAdjustStateOnChange = <TValue>(
  value: TValue,
  adjustOwnState: AdjustOwnState<TValue>
) => {
  const [previousValue, setPreviousValue] = React.useState(value)

  if (!Object.is(value, previousValue)) {
    setPreviousValue(value)
    adjustOwnState(value, previousValue)
  }
}
