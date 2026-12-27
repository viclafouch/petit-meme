import { toast } from 'sonner'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { FormErrorAlert } from '~/components/form/form-alerts'
import { NewPasswordFields } from '~/components/form/new-password-fields'
import { useAppForm } from '~/components/form/use-app-form'
import { LoadingButton } from '~/components/ui/loading-button'
import { PASSWORD_WITH_CONFIRMATION_SCHEMA } from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toAuthErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'

const CREATE_NEW_PASSWORD_FORM_OPTIONS = formOptions({
  defaultValues: {
    password: '',
    confirmPassword: ''
  },
  validators: {
    onChange: PASSWORD_WITH_CONFIRMATION_SCHEMA
  }
})

type CreateNewPasswordFormProps = {
  token: string
}

export const CreateNewPasswordForm = ({
  token
}: CreateNewPasswordFormProps) => {
  const router = useRouter()

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ newPassword }: { newPassword: string }) => {
      await unwrapAuthResult(authClient.resetPassword({ newPassword, token }))
    },
    onError: (error) => {
      captureUnexpectedAuthError(error, 'reset-password')
    },
    onSuccess: () => {
      toast.success(m.auth_password_changed_toast())
      void router.navigate({ to: '/' })
    }
  })

  const form = useAppForm({
    ...CREATE_NEW_PASSWORD_FORM_OPTIONS,
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      resetPasswordMutation.mutate({ newPassword: value.password })
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex w-full flex-col items-center gap-y-4">
        <h1 className="text-center text-xl font-semibold text-balance">
          {m.auth_create_new_password_heading()}
        </h1>
        <NewPasswordFields
          form={form}
          fields={{ password: 'password', confirmPassword: 'confirmPassword' }}
          passwordLabel={m.common_password()}
        />
        <LoadingButton
          isLoading={resetPasswordMutation.isPending}
          type="submit"
          className="w-full"
        >
          {m.common_confirm()}
        </LoadingButton>
        <FormErrorAlert
          error={resetPasswordMutation.error}
          getMessage={toAuthErrorMessage}
        />
      </form.Form>
    </form.AppForm>
  )
}
