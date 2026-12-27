import type React from 'react'
import { cn } from '~/lib/utils'
import { FIELD_FOCUS_INVALID_CLASS } from './control-classes'

type TextareaProps = React.ComponentProps<'textarea'>

const Textarea = ({ className, ...props }: TextareaProps) => {
  return (
    // oxlint-disable-next-line react/forbid-elements -- this is the shadcn `Textarea` every other file must use
    <textarea
      data-slot="textarea"
      className={cn(
        'flex field-sizing-content max-h-[10lh] min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 pointer-fine:text-sm',
        FIELD_FOCUS_INVALID_CLASS,
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
