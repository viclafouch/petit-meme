import type React from 'react'
import { useSpinDelay } from 'spin-delay'
import { Button } from '~/components/ui/button'
import { LoadingSpinner } from '~/components/ui/spinner'
import { m } from '~/paraglide/messages'

type LoadingButtonProps = React.ComponentProps<typeof Button> & {
  isLoading: boolean
  loadingText?: string
}

export const LoadingButton = ({
  children,
  disabled,
  loadingText = m.common_loading(),
  isLoading,
  ...props
}: LoadingButtonProps) => {
  const showSpinner = useSpinDelay(isLoading, { delay: 500, minDuration: 200 })

  return (
    <Button {...props} disabled={disabled || isLoading} aria-busy={isLoading}>
      {showSpinner ? (
        <>
          <LoadingSpinner />
          {loadingText}
        </>
      ) : (
        children
      )}
    </Button>
  )
}
