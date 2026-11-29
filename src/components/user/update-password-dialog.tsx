import type { User } from 'better-auth'
import { CircleAlert } from 'lucide-react'
import { z } from 'zod'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import type { WithDialog } from '~/@types/dialog'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '~/components/animate-ui/base/dialog'
import { HiddenUsernameInput } from '~/components/form/credential-fields'
import { FormErrorAlert, FormSuccessAlert } from '~/components/form/form-alerts'
import { useAppForm } from '~/components/form/use-app-form'
import { LoadingButton } from '~/components/ui/loading-button'
import { getPasswordSchema } from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toChangePasswordErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'

const getUpdatePasswordSchema = () => {
  const passwordField = getPasswordSchema()

  return z
    .object({
      currentPassword: z.string().min(1, { error: m.validation_required() }),
      newPassword: passwordField,
      confirmPassword: passwordField
    })
    .refine(
      (data) => {
        return data.newPassword === data.confirmPassword
      },
      {
        error: m.validation_passwords_dont_match(),
        path: ['confirmPassword']
      }
    )
}

const getUpdatePasswordFormOpts = () => {
  return formOptions({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    },
    validators: {
      onChange: getUpdatePasswordSchema()
    }
  })
}

type UpdatePasswordFormProps = {
  email: string
}

const UpdatePasswordForm = ({ email }: UpdatePasswordFormProps) => {
  const updatePasswordMutation = useMutation({
    mutationFn: async ({
      currentPassword,
      newPassword
    }: {
      currentPassword: string
      newPassword: string
    }) => {
      await unwrapAuthResult(
        authClient.changePassword({
          currentPassword,
          newPassword,
          revokeOtherSessions: true
        })
      )
    },
    onError: (error) => {
      captureUnexpectedAuthError(error, 'update-password')
    },
    onSuccess: () => {
      form.reset()
    }
  })

  const form = useAppForm({
    ...getUpdatePasswordFormOpts(),
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      updatePasswordMutation.mutate({
        currentPassword: value.currentPassword,
        newPassword: value.newPassword
      })
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col items-center gap-y-6 w-full">
        <HiddenUsernameInput email={email} />
        <div className="flex flex-col items-center gap-y-4 w-full">
          <form.AppField
            name="currentPassword"
            children={(field) => {
              return (
                <field.PasswordField
                  label={m.auth_current_password()}
                  kind="current"
                  name="current-password"
                />
              )
            }}
          />
          <form.AppField
            name="newPassword"
            children={(field) => {
              return (
                <field.PasswordField
                  label={m.auth_new_password()}
                  kind="new"
                  placeholder="*******"
                  name="password"
                />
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
            isLoading={updatePasswordMutation.isPending}
            type="submit"
            className="w-full"
          >
            {m.auth_update()}
          </LoadingButton>
          <FormErrorAlert
            error={updatePasswordMutation.error}
            getMessage={toChangePasswordErrorMessage}
          />
          {updatePasswordMutation.isSuccess ? (
            <FormSuccessAlert
              icon={CircleAlert}
              title={m.auth_password_updated_title()}
              description={m.auth_password_updated_description()}
            />
          ) : null}
        </div>
      </form.Form>
    </form.AppForm>
  )
}

type UpdatePasswordDialogProps = WithDialog<{ user: User }>

export const UpdatePasswordDialog = ({
  open,
  onOpenChange,
  user
}: UpdatePasswordDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{m.settings_change_password()}</DialogTitle>
        </DialogHeader>
        <div>
          <UpdatePasswordForm email={user.email} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
