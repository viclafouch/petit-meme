import { CheckIcon } from 'lucide-react'
import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox'
import { cn } from '~/lib/utils'
import { FIELD_FOCUS_INVALID_CLASS } from './control-classes'

type CheckboxProps = CheckboxPrimitive.Root.Props

const Checkbox = ({ className, ...props }: CheckboxProps) => {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        FIELD_FOCUS_INVALID_CLASS,
        'peer relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input shadow-xs transition-shadow outline-none in-[[data-slot=field]:has(:disabled)]:opacity-50 in-[[data-slot=field-label]:has(:focus-visible)]:ring-0 in-[[data-slot=field-label]:has(:focus-visible)]:not-data-checked:border-input after:absolute after:-inset-x-3 after:-inset-y-2 data-disabled:cursor-not-allowed data-disabled:opacity-50 aria-invalid:aria-checked:border-primary dark:bg-input/30 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground in-[[data-slot=field-label]:has(:focus-visible)]:data-checked:border-primary dark:data-checked:bg-primary',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <CheckIcon />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
