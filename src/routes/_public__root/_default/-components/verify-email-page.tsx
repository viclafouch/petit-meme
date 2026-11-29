import { getRouteApi, Navigate } from '@tanstack/react-router'
import { VerifyEmailForm } from '~/components/auth/verify-email-form'
import { AuthCard } from './auth-card'

const verifyEmailRouteApi = getRouteApi('/_public__root/_default/verify-email')

export const VerifyEmailPage = () => {
  const search = verifyEmailRouteApi.useSearch()

  if (!search.token) {
    return <Navigate to="/" />
  }

  return (
    <AuthCard>
      <VerifyEmailForm token={search.token} />
    </AuthCard>
  )
}
