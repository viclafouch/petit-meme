import { useAdjustStateOnChange } from '~/hooks/use-adjust-state-on-change'

export const useAdjustStateOnRise = (
  value: boolean,
  adjustOwnState: () => void
) => {
  useAdjustStateOnChange(value, (isRisen) => {
    if (isRisen) {
      adjustOwnState()
    }
  })
}
