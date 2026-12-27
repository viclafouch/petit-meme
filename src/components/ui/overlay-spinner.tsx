import type React from 'react'
import { LoadingSpinner } from '~/components/ui/spinner'

type OverlaySpinnerProps = React.ComponentProps<'div'>

export const OverlaySpinner = (props: OverlaySpinnerProps) => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-50 flex animate-in items-center justify-center bg-black/50 fade-in"
      {...props}
    >
      <LoadingSpinner />
    </div>
  )
}
