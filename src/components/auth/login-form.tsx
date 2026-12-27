import { CircleExclamationPoint } from 'lucide-react'
import { z } from 'zod'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { ForgotPasswordLink } from '~/components/auth/forgot-password-link'
import { LastLoginBadge } from '~/components/auth/last-login-badge'
import { useResetAccountData } from '~/components/auth/use-reset-account-data'
import { FormErrorAlert } from '~/components/form/form-alerts'
import { useAppForm } from '~/components/form/use-app-form'
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert'
import { LoadingButton } from '~/components/ui/loading-button'
import { CURRENT_PASSWORD_SCHEMA, EMAIL_SCHEMA } from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toAuthErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'

type LoginFormProps = {
  lastLoginMethod: string | null
  onOpenChange?: (open: boolean) => void
}

const LOGIN_SCHEMA = z.object({
  email: EMAIL_SCHEMA,
  password: CURRENT_PASSWORD_SCHEMA
})

const LOGIN_FORM_OPTIONS = formOptions({
  defaultValues: {
    email: '',
    password: ''
  },
  validators: {
    onChange: LOGIN_SCHEMA
  }
})

export const LoginForm = ({
  onOpenChange,
  lastLoginMethod
}: LoginFormProps) => {
  const resetAccountData = useResetAccountData()

  const signInMutation = useMutation({
    mutationFn: async ({
      email,
      password
    }: {
      email: string
      password: string
    }) => {
      await unwrapAuthResult(authClient.signIn.email({ email, password }))
    },
    onError: (error) => {
      captureUnexpectedAuthError(error, 'sign-in')
    },
    onSuccess: async () => {
      await resetAccountData()

      onOpenChange?.(false)
    }
  })

  const isEmailNotVerified =
    signInMutation.error?.message === 'EMAIL_NOT_VERIFIED'

  const form = useAppForm({
    ...LOGIN_FORM_OPTIONS,
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      signInMutation.mutate({
        email: value.email,
        password: value.password
      })
    }
  })

  const isLastLoginEmail = lastLoginMethod === 'email'

  return (
    <form.AppForm>
      <form.Form className="flex w-full flex-col items-center gap-y-4">
        <form.AppField
          name="email"
          children={(field) => {
            return <field.EmailField />
          }}
        />
        <form.AppField
          name="password"
          children={(field) => {
            return (
              <field.PasswordField label={m.common_password()} kind="current" />
            )
          }}
        />
        <ForgotPasswordLink
          onClick={() => {
            onOpenChange?.(false)
          }}
        />
        <LoadingButton
          isLoading={signInMutation.isPending}
          type="submit"
          className="relative w-full"
        >
          {m.nav_sign_in()}
          {isLastLoginEmail ? <LastLoginBadge /> : null}
        </LoadingButton>
        <FormErrorAlert
          error={isEmailNotVerified ? null : signInMutation.error}
          getMessage={toAuthErrorMessage}
        />
        {isEmailNotVerified ? (
          <Alert variant="destructive" role="alert">
            <CircleExclamationPoint />
            <AlertTitle>{m.auth_email_not_verified_title()}</AlertTitle>
            <AlertDescription>
              {m.auth_email_not_verified_description()}
            </AlertDescription>
          </Alert>
        ) : null}
      </form.Form>
    </form.AppForm>
  )
}
