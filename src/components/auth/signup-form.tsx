import { CircleCheckBig } from 'lucide-react'
import { z } from 'zod'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { FormErrorAlert, FormSuccessAlert } from '~/components/form/form-alerts'
import { TermsConsentLabel } from '~/components/form/terms-consent-label'
import { useAppForm } from '~/components/form/use-app-form'
import { LoadingButton } from '~/components/ui/loading-button'
import {
  getEmailSchema,
  getPasswordWithConfirmationSchema,
  getUserNameSchema,
  USER_NAME_MAX_LENGTH
} from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toAuthErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'
import { localizeHref } from '~/paraglide/runtime'

const getSignupSchema = () => {
  return z
    .object({
      name: getUserNameSchema(),
      email: getEmailSchema(),
      acceptTerms: z.literal(true, {
        error: m.validation_accept_terms()
      })
    })
    .and(getPasswordWithConfirmationSchema())
}

const getSignupFormOpts = () => {
  return formOptions({
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false
    },
    validators: {
      onChange: getSignupSchema()
    }
  })
}

export const SignupForm = () => {
  const signupMutation = useMutation({
    mutationFn: async ({
      email,
      password,
      name
    }: {
      email: string
      password: string
      name: string
    }) => {
      await unwrapAuthResult(
        authClient.signUp.email({
          email,
          password,
          name,
          callbackURL: localizeHref('/')
        })
      )
    },
    onError: (error) => {
      captureUnexpectedAuthError(error, 'sign-up')
    },
    onSuccess: async () => {
      form.reset()
    }
  })

  const form = useAppForm({
    ...getSignupFormOpts(),
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      signupMutation.mutate({
        email: value.email,
        password: value.password,
        name: value.name
      })
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col items-center gap-y-4 w-full">
        <form.AppField
          name="name"
          children={(field) => {
            return (
              <field.TextField
                label={m.auth_username()}
                required
                type="text"
                autoComplete="nickname"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={USER_NAME_MAX_LENGTH}
                placeholder={m.auth_name_placeholder()}
              />
            )
          }}
        />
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
        <form.AppField
          name="acceptTerms"
          children={(field) => {
            return (
              <field.CheckboxField
                label={
                  <TermsConsentLabel prefix={m.auth_accept_terms_prefix()} />
                }
              />
            )
          }}
        />
        <LoadingButton
          isLoading={signupMutation.isPending}
          type="submit"
          className="w-full"
        >
          {m.auth_create_account()}
        </LoadingButton>
        <FormErrorAlert
          error={signupMutation.error}
          getMessage={toAuthErrorMessage}
        />
        {signupMutation.isSuccess ? (
          <FormSuccessAlert
            icon={CircleCheckBig}
            title={m.auth_signup_success_title()}
            description={m.auth_signup_success_description()}
          />
        ) : null}
      </form.Form>
    </form.AppForm>
  )
}
