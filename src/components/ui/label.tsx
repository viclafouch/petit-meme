import type React from 'react'
import { cn } from '~/lib/utils'

type LabelProps = React.ComponentProps<'label'>

const Label = ({ className, ...props }: LabelProps) => {
  return (
    // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the caller passes `htmlFor` or nests the control through the spread props
    <label
      data-slot="label"
      className={cn(
        'flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}

export { Label }
