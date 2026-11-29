import type React from 'react'
import { useFormContext } from '~/components/form/form-context'

type FormProps = Omit<
  React.ComponentProps<'form'>,
  'onSubmit' | 'noValidate'
> & {
  onBeforeSubmit?: () => void
}

export const Form = ({ onBeforeSubmit, ...formProps }: FormProps) => {
  const form = useFormContext()

  return (
    <form
      {...formProps}
      onSubmit={(event) => {
        event.preventDefault()
        onBeforeSubmit?.()
        void form.handleSubmit()
      }}
      noValidate
    />
  )
}
