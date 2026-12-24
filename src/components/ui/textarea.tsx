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
        'border-input placeholder:text-muted-foreground dark:bg-input/30 flex field-sizing-content min-h-16 max-h-[10lh] w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none disabled:cursor-not-allowed disabled:opacity-50 pointer-fine:text-sm',
        FIELD_FOCUS_INVALID_CLASS,
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
