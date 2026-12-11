import { createFormHook } from '@tanstack/react-form'
import { CheckboxField } from '~/components/form/checkbox-field'
import { ClipboardPasteField } from '~/components/form/clipboard-paste-field'
import { EmailField, PasswordField } from '~/components/form/credential-fields'
import { Form } from '~/components/form/form'
import { fieldContext, formContext } from '~/components/form/form-context'
import { FormFooter } from '~/components/form/form-footer'
import { TextField } from '~/components/form/text-field'

export const { useAppForm, withFieldGroup } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    EmailField,
    PasswordField,
    ClipboardPasteField,
    CheckboxField
  },
  formComponents: {
    Form,
    FormFooter
  }
})
