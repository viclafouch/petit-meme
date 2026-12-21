import { toast } from 'sonner'
import { z } from 'zod'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { ForgotPasswordLink } from '~/components/auth/forgot-password-link'
import { useResetAccountData } from '~/components/auth/use-reset-account-data'
import { FormErrorAlert } from '~/components/form/form-alerts'
import { useAppForm } from '~/components/form/use-app-form'
import { LoadingButton } from '~/components/ui/loading-button'
import { getErrorMessage, matchIsRateLimitError } from '~/helpers/error'
import { toAuthErrorMessage } from '~/lib/auth-errors'
import { matchHasCheckoutIntent } from '~/lib/checkout-intent'
import { focusFirstInvalidField } from '~/lib/form'
import { captureWithFeature } from '~/lib/sentry'
import { m } from '~/paraglide/messages'
import { verifyEmail } from '~/server/auth/email-verification.functions'

const getVerifyEmailFormOpts = () => {
  return formOptions({
    defaultValues: {
      password: ''
    },
    validators: {
      onChange: z.object({
        password: z.string().min(1, { error: m.validation_required() })
      })
    }
  })
}

type VerifyEmailFormProps = {
  token: string
}

export const VerifyEmailForm = ({ token }: VerifyEmailFormProps) => {
  const router = useRouter()
  const resetAccountData = useResetAccountData()

  const verifyEmailMutation = useMutation({
    mutationFn: ({ password }: { password: string }) => {
      return verifyEmail({ data: { token, password } })
    },
    onError: (error) => {
      captureWithFeature(error, 'verify-email')
    },
    onSuccess: async () => {
      toast.success(m.auth_verify_email_success_toast())
      await resetAccountData()
      await router.navigate({
        to: matchHasCheckoutIntent() ? '/pricing' : '/'
      })
    }
  })

  const form = useAppForm({
    ...getVerifyEmailFormOpts(),
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      verifyEmailMutation.mutate({ password: value.password })
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col items-center gap-y-4 w-full">
        <h1 className="text-xl font-semibold text-center text-balance">
          {m.auth_verify_email_heading()}
        </h1>
        <p className="text-sm text-muted-foreground text-center text-pretty">
          {m.auth_verify_email_description()}
        </p>
        <form.AppField
          name="password"
          children={(field) => {
            return (
              <field.PasswordField label={m.common_password()} kind="current" />
            )
          }}
        />
        <ForgotPasswordLink />
        <LoadingButton
          isLoading={verifyEmailMutation.isPending}
          type="submit"
          className="w-full"
        >
          {m.auth_verify_email_submit()}
        </LoadingButton>
        <FormErrorAlert
          error={verifyEmailMutation.error}
          getMessage={(error) => {
            return matchIsRateLimitError(error)
              ? getErrorMessage(error)
              : toAuthErrorMessage(error)
          }}
        />
      </form.Form>
    </form.AppForm>
  )
}
