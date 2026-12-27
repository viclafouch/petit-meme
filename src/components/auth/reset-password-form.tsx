import { z } from 'zod'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { FormErrorAlert, FormSuccessAlert } from '~/components/form/form-alerts'
import { useAppForm } from '~/components/form/use-app-form'
import { LoadingButton } from '~/components/ui/loading-button'
import { EMAIL_SCHEMA } from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toAuthErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'
import { localizeHref } from '~/paraglide/runtime'

const RESET_PASSWORD_FORM_OPTIONS = formOptions({
  defaultValues: {
    email: ''
  },
  validators: {
    onChange: z.object({ email: EMAIL_SCHEMA })
  }
})

export const ResetPasswordForm = () => {
  const resetPasswordMutation = useMutation({
    mutationFn: async ({ email }: { email: string }) => {
      await unwrapAuthResult(
        authClient.requestPasswordReset({
          email,
          redirectTo: localizeHref('/password/create-new')
        })
      )
    },
    onError: (error) => {
      captureUnexpectedAuthError(error, 'request-password-reset')
    },
    onSuccess: () => {
      form.reset()
    }
  })

  const form = useAppForm({
    ...RESET_PASSWORD_FORM_OPTIONS,
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      resetPasswordMutation.mutate({ email: value.email })
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex w-full flex-col items-center gap-y-6">
        <h1 className="mx-center max-w-sm text-center text-xl font-semibold text-balance">
          {m.auth_reset_password_heading()}
        </h1>
        <div className="flex w-full flex-col items-center gap-y-4">
          <form.AppField
            name="email"
            children={(field) => {
              return <field.EmailField />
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
          {resetPasswordMutation.isSuccess ? (
            <FormSuccessAlert
              title={m.auth_reset_email_sent_title()}
              description={m.auth_reset_email_sent_description()}
            />
          ) : null}
        </div>
      </form.Form>
    </form.AppForm>
  )
}
