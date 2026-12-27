import type { User } from 'better-auth'
import { z } from 'zod'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import type { DialogTriggerRender } from '~/@types/dialog'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/animate-ui/base/dialog'
import { HiddenUsernameInput } from '~/components/form/credential-fields'
import { FormErrorAlert, FormSuccessAlert } from '~/components/form/form-alerts'
import { NewPasswordFields } from '~/components/form/new-password-fields'
import { useAppForm } from '~/components/form/use-app-form'
import { LoadingButton } from '~/components/ui/loading-button'
import { CURRENT_PASSWORD_SCHEMA, NEW_PASSWORD_SCHEMA } from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toChangePasswordErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'

const UPDATE_PASSWORD_SCHEMA = z
  .object({
    currentPassword: CURRENT_PASSWORD_SCHEMA,
    newPassword: NEW_PASSWORD_SCHEMA,
    confirmPassword: NEW_PASSWORD_SCHEMA
  })
  .refine(
    (data) => {
      return data.newPassword === data.confirmPassword
    },
    {
      error: () => {
        return m.validation_passwords_dont_match()
      },
      path: ['confirmPassword']
    }
  )

const UPDATE_PASSWORD_FORM_OPTIONS = formOptions({
  defaultValues: {
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  },
  validators: {
    onChange: UPDATE_PASSWORD_SCHEMA
  }
})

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
    ...UPDATE_PASSWORD_FORM_OPTIONS,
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
      <form.Form className="flex w-full flex-col items-center gap-y-6">
        <HiddenUsernameInput email={email} />
        <div className="flex w-full flex-col items-center gap-y-4">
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
          <NewPasswordFields
            form={form}
            fields={{
              password: 'newPassword',
              confirmPassword: 'confirmPassword'
            }}
            passwordLabel={m.auth_new_password()}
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
              title={m.auth_password_updated_title()}
              description={m.auth_password_updated_description()}
            />
          ) : null}
        </div>
      </form.Form>
    </form.AppForm>
  )
}

type UpdatePasswordDialogProps = {
  user: User
  trigger: DialogTriggerRender
}

export const UpdatePasswordDialog = ({
  user,
  trigger
}: UpdatePasswordDialogProps) => {
  return (
    <Dialog>
      <DialogTrigger render={trigger} />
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
