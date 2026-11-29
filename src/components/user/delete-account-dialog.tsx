import React from 'react'
import type { User } from 'better-auth'
import { MessageCircleWarning } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { formOptions } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import type { DialogTriggerRender } from '~/@types/dialog'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/animate-ui/base/dialog'
import { useResetAccountData } from '~/components/auth/use-reset-account-data'
import { HiddenUsernameInput } from '~/components/form/credential-fields'
import { FormErrorAlert } from '~/components/form/form-alerts'
import { useAppForm } from '~/components/form/use-app-form'
import { Alert, AlertDescription } from '~/components/ui/alert'
import { Button } from '~/components/ui/button'
import { LoadingButton } from '~/components/ui/loading-button'
import { authClient } from '~/lib/auth-client'
import {
  captureUnexpectedAuthError,
  toAuthErrorMessage,
  unwrapAuthResult
} from '~/lib/auth-errors'
import { focusFirstInvalidField } from '~/lib/form'
import { m } from '~/paraglide/messages'

const getDeleteAccountSchema = () => {
  return z.object({
    currentPassword: z.string().min(1, { error: m.validation_required() })
  })
}

const getDeleteAccountFormOpts = () => {
  return formOptions({
    defaultValues: {
      currentPassword: ''
    },
    validators: {
      onChange: getDeleteAccountSchema()
    }
  })
}

type DeleteAccountFormProps = {
  email: string
  onCancel: () => void
}

const DeleteAccountForm = ({ email, onCancel }: DeleteAccountFormProps) => {
  const router = useRouter()
  const resetAccountData = useResetAccountData()

  const deleteAccountMutation = useMutation({
    mutationFn: async ({ currentPassword }: { currentPassword: string }) => {
      await unwrapAuthResult(
        authClient.deleteUser({ password: currentPassword })
      )
    },
    onError: (error) => {
      captureUnexpectedAuthError(error, 'delete-account')
    },
    onSuccess: async () => {
      await resetAccountData()
      toast.success(m.auth_account_deleted_toast())
      await router.navigate({ to: '/' })
    }
  })

  const form = useAppForm({
    ...getDeleteAccountFormOpts(),
    onSubmitInvalid: focusFirstInvalidField
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col items-center gap-y-6 w-full">
        <HiddenUsernameInput email={email} />
        <div className="flex flex-col items-center gap-y-4 w-full">
          <form.Subscribe
            selector={(state) => {
              return [state.isSubmitted, state.values.currentPassword] as const
            }}
            children={([isSubmitted, currentPassword]) => {
              return isSubmitted ? (
                <div className="flex flex-col items-center gap-y-4 w-full">
                  <Alert variant="default">
                    <MessageCircleWarning />
                    <AlertDescription>
                      {m.auth_delete_confirm_warning()}
                    </AlertDescription>
                  </Alert>
                  <LoadingButton
                    isLoading={deleteAccountMutation.isPending}
                    variant="destructive"
                    className="w-full"
                    onClick={() => {
                      if (deleteAccountMutation.isPending) {
                        return
                      }

                      deleteAccountMutation.mutate({ currentPassword })
                    }}
                  >
                    {m.auth_confirm_deletion()}
                  </LoadingButton>
                  <Button
                    variant="default"
                    type="button"
                    className="w-full"
                    onClick={() => {
                      onCancel()
                    }}
                  >
                    {m.common_cancel()}
                  </Button>
                  <FormErrorAlert
                    error={deleteAccountMutation.error}
                    getMessage={toAuthErrorMessage}
                  />
                </div>
              ) : (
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
                  <Button
                    type="submit"
                    variant="destructive"
                    className="w-full"
                  >
                    {m.auth_delete()}
                  </Button>
                </div>
              )
            }}
          />
        </div>
      </form.Form>
    </form.AppForm>
  )
}

type DeleteAccountDialogProps = {
  user: User
  mustCancelSubscriptionFirst: boolean
  trigger: DialogTriggerRender
}

export const DeleteAccountDialog = ({
  user,
  mustCancelSubscriptionFirst,
  trigger
}: DeleteAccountDialogProps) => {
  const [isOpen, setIsOpen] = React.useState(false)

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (nextOpen && mustCancelSubscriptionFirst) {
          toast.error(m.settings_cancel_subscription_first())

          return
        }

        setIsOpen(nextOpen)
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{m.settings_delete_account()}</DialogTitle>
        </DialogHeader>
        <div>
          <DeleteAccountForm
            email={user.email}
            onCancel={() => {
              setIsOpen(false)
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
