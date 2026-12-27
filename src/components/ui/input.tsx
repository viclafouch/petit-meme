import type React from 'react'
import { cn } from '~/lib/utils'
import { FIELD_FOCUS_INVALID_CLASS } from './control-classes'

type InputProps = React.ComponentProps<'input'>

const Input = ({ className, type, ...props }: InputProps) => {
  return (
    // oxlint-disable-next-line react/forbid-elements -- this is the shadcn `Input` every other file must use
    <input
      type={type}
      data-slot="input"
      className={cn(
        'flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 pointer-fine:text-sm',
        'text-primary',
        FIELD_FOCUS_INVALID_CLASS,
        className
      )}
      {...props}
    />
  )
}

export { Input }
