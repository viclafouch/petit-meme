import { Link } from '@tanstack/react-router'
import { m } from '~/paraglide/messages'

type ForgotPasswordLinkProps = {
  onClick?: () => void
}

export const ForgotPasswordLink = ({ onClick }: ForgotPasswordLinkProps) => {
  return (
    <div className="w-full flex justify-end">
      <Link
        to="/password/reset"
        className="underline text-xs text-muted-foreground py-2"
        onClick={onClick}
      >
        {m.auth_forgot_password()}
      </Link>
    </div>
  )
}
