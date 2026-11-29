import React from 'react'

type OnChange<TValue> = (value: TValue, previousValue: TValue) => void

export const useChangeEffect = <TValue>(
  value: TValue,
  onChange: OnChange<TValue>
) => {
  const previousValueRef = React.useRef(value)
  const handleChange = React.useEffectEvent(onChange)

  React.useEffect(() => {
    const previousValue = previousValueRef.current

    if (Object.is(value, previousValue)) {
      return
    }

    previousValueRef.current = value
    handleChange(value, previousValue)
  }, [value])
}
