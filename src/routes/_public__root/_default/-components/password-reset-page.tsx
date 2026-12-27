import { ResetPasswordForm } from '~/components/auth/reset-password-form'

export const PasswordResetPage = () => {
  return (
    <div className="flex w-full justify-center sm:py-20">
      <div className="flex w-full flex-col items-center gap-y-4 rounded-md border border-muted bg-background px-6 py-8 shadow-md sm:max-w-md">
        <ResetPasswordForm />
      </div>
    </div>
  )
}
