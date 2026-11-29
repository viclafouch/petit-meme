import { Ban } from 'lucide-react'
import { getRouteApi, Link, Navigate } from '@tanstack/react-router'
import { CreateNewPasswordForm } from '~/components/auth/create-new-password-form'
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert'
import { m } from '~/paraglide/messages'
import { AuthCard } from './auth-card'

const createNewPasswordRouteApi = getRouteApi(
  '/_public__root/_default/password/create-new'
)

export const CreateNewPasswordPage = () => {
  const search = createNewPasswordRouteApi.useSearch()

  if (search.error === 'INVALID_TOKEN') {
    return (
      <div className="max-w-lg mx-auto">
        <Alert variant="destructive">
          <Ban />
          <AlertTitle>{m.auth_invalid_link_title()}</AlertTitle>
          <AlertDescription>
            {m.auth_invalid_link_description()}
            <br />
            <br />
            <Link to="/password/reset" className="underline">
              {m.auth_request_new_link()}
            </Link>
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  if (!search.token) {
    return <Navigate to="/" />
  }

  return (
    <AuthCard>
      <CreateNewPasswordForm token={search.token} />
    </AuthCard>
  )
}
