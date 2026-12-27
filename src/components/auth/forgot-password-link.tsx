import { Link } from '@tanstack/react-router'
import { m } from '~/paraglide/messages'

type ForgotPasswordLinkProps = {
  onClick?: () => void
}

export const ForgotPasswordLink = ({ onClick }: ForgotPasswordLinkProps) => {
  return (
    <div className="flex w-full justify-end">
      <Link
        to="/password/reset"
        className="py-2 text-xs text-muted-foreground underline"
        onClick={onClick}
      >
        {m.auth_forgot_password()}
      </Link>
    </div>
  )
}
