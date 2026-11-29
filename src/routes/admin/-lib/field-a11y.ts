import type { AnyFieldApi } from '@tanstack/react-form'
import { matchIsFieldInvalid } from '~/lib/form'

type FieldA11yOptions = {
  hasDescription?: boolean
}

export const getFieldA11y = (
  field: AnyFieldApi,
  { hasDescription = false }: FieldA11yOptions = {}
) => {
  const isInvalid = matchIsFieldInvalid(field)
  const descriptionId = `${field.name}-description`
  const describedByIds = [
    hasDescription ? descriptionId : null,
    isInvalid ? `${field.name}-error` : null
  ].filter(Boolean)

  return {
    isInvalid,
    descriptionId,
    controlProps: {
      'aria-invalid': isInvalid,
      'aria-describedby':
        describedByIds.length > 0 ? describedByIds.join(' ') : undefined
    }
  }
}
