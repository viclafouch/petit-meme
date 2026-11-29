import { toast } from 'sonner'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { FormErrorAlert } from '~/components/form/form-alerts'
import { useAppForm } from '~/components/form/use-app-form'
import { LoadingButton } from '~/components/ui/loading-button'
import { getPasswordWithConfirmationSchema } from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toAuthErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'

const getCreateNewPasswordFormOpts = () => {
  return formOptions({
    defaultValues: {
      password: '',
      confirmPassword: ''
    },
    validators: {
      onChange: getPasswordWithConfirmationSchema()
    }
  })
}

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
    ...getCreateNewPasswordFormOpts(),
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      resetPasswordMutation.mutate({ newPassword: value.password })
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col items-center gap-y-4 w-full">
        <h1 className="text-xl font-semibold text-center text-balance">
          {m.auth_create_new_password_heading()}
        </h1>
        <form.AppField
          name="password"
          children={(field) => {
            return (
              <field.PasswordField label={m.common_password()} kind="new" />
            )
          }}
        />
        <form.AppField
          name="confirmPassword"
          children={(field) => {
            return (
              <field.PasswordField
                label={m.auth_confirm_password()}
                kind="new"
              />
            )
          }}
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
