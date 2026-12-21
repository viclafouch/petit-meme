import type React from 'react'
import { cn } from '~/lib/utils'

type AuroraBannerProps = {
  children: React.ReactNode
  hasAurora?: boolean
}

export const AuroraBanner = ({
  children,
  hasAurora = true
}: AuroraBannerProps) => {
  return (
    <output
      className={cn(
        'relative flex min-h-10 items-center justify-center px-2 py-1.5 text-center text-sm font-medium text-foreground',
        hasAurora && 'aurora'
      )}
    >
      {children}
    </output>
  )
}
