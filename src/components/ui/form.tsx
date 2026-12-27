import React from 'react'
import { CircleExclamationPoint } from 'lucide-react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { Label } from '~/components/ui/label'
import { cn } from '~/lib/utils'

const useFormField = () => {
  const itemContext = React.useContext(FormItemContext)

  if (!itemContext) {
    throw new Error('useFormField must be used within a FormItem')
  }

  const { id, error, hasDescription, setHasDescription } = itemContext

  return {
    id,
    error,
    hasDescription,
    setHasDescription,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`
  }
}

type FormItemContextValue = {
  id: string
  error?: string
  hasDescription: boolean
  setHasDescription: (hasDescription: boolean) => void
}

const FormItemContext = React.createContext<FormItemContextValue | null>(null)

type FormItemProps = React.ComponentProps<'div'> & { error?: string }

const FormItem = ({ className, error, ...props }: FormItemProps) => {
  const id = React.useId()
  const [hasDescription, setHasDescription] = React.useState(false)

  const value = React.useMemo(() => {
    return {
      id,
      error,
      hasDescription,
      setHasDescription
    }
  }, [id, error, hasDescription])

  return (
    <FormItemContext value={value}>
      <div
        data-slot="form-item"
        className={cn('grid w-full gap-1.5', className)}
        {...props}
      />
    </FormItemContext>
  )
}

type FormLabelProps = React.ComponentProps<typeof Label>

const FormLabel = ({ className, ...props }: FormLabelProps) => {
  const { error, formItemId } = useFormField()

  return (
    <Label
      data-slot="form-label"
      data-error={Boolean(error)}
      className={cn('data-[error=true]:text-destructive', className)}
      htmlFor={formItemId}
      {...props}
    />
  )
}

type FormControlProps = useRender.ComponentProps<'div'>

const FormControl = ({ render, ...props }: FormControlProps) => {
  const {
    error,
    hasDescription,
    formItemId,
    formDescriptionId,
    formMessageId
  } = useFormField()
  const describedByIds = [
    hasDescription ? formDescriptionId : null,
    error ? formMessageId : null
  ].filter(Boolean)

  return useRender({
    render,
    props: mergeProps<'div'>(
      {
        id: formItemId,
        'aria-describedby':
          describedByIds.length > 0 ? describedByIds.join(' ') : undefined,
        'aria-invalid': Boolean(error)
      },
      props
    ),
    state: {
      slot: 'form-control'
    }
  })
}

type FormDescriptionProps = React.ComponentProps<'p'>

const FormDescription = ({ className, ...props }: FormDescriptionProps) => {
  const { formDescriptionId, setHasDescription } = useFormField()

  React.useEffect(() => {
    setHasDescription(true)

    return () => {
      setHasDescription(false)
    }
  }, [setHasDescription])

  return (
    <p
      data-slot="form-description"
      id={formDescriptionId}
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

type FormMessageProps = React.ComponentProps<'p'>

const FormMessage = ({ className, ...props }: FormMessageProps) => {
  const { error, formMessageId } = useFormField()
  const body = error ? (error ?? '') : props.children

  if (!body) {
    return null
  }

  return (
    <p
      data-slot="form-message"
      id={formMessageId}
      className={cn(
        'flex items-start gap-1.5 text-sm text-destructive',
        className
      )}
      {...props}
    >
      <CircleExclamationPoint className="mt-[3px] size-3.5 shrink-0" />
      {body}
    </p>
  )
}

export { FormControl, FormDescription, FormItem, FormLabel, FormMessage }
