import type React from 'react'
import { useFieldContext } from '~/components/form/form-context'
import {
  FormControl,
  FormItem,
  FormLabel,
  FormMessage
} from '~/components/ui/form'
import { Input } from '~/components/ui/input'
import { getFieldErrorMessage } from '~/lib/form'

type TextFieldProps = {
  label: string
  transform?: (value: string) => string
} & Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'onBlur'>

export const TextField = ({
  label,
  transform,
  ...inputProps
}: TextFieldProps) => {
  const field = useFieldContext<string>()

  return (
    <FormItem error={getFieldErrorMessage(field)}>
      <FormLabel>{label}</FormLabel>
      <FormControl
        render={
          <Input
            name={field.name}
            {...inputProps}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(
                transform ? transform(event.target.value) : event.target.value
              )
            }}
          />
        }
      />
      <FormMessage />
    </FormItem>
  )
}
