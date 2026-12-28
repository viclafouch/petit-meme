import React from 'react'
import { useRouter } from '@tanstack/react-router'

export const useHistoryBack = (onBack: () => void) => {
  const { history } = useRouter()
  const handleBack = React.useEffectEvent(onBack)

  React.useEffect(() => {
    return history.subscribe(({ action }) => {
      if (action.type === 'BACK') {
        handleBack()
      }
    })
  }, [history])
}
