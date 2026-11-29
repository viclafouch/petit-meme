import type { AnyFieldApi } from '@tanstack/react-form'
import { FieldError } from '~/components/ui/field'
import { matchIsFieldInvalid } from '~/lib/form'

type InvalidFieldErrorProps = {
  field: AnyFieldApi
}

export const InvalidFieldError = ({ field }: InvalidFieldErrorProps) => {
  return matchIsFieldInvalid(field) ? (
    <FieldError id={`${field.name}-error`} errors={field.state.meta.errors} />
  ) : null
}
