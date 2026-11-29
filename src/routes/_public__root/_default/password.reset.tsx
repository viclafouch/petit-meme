import { createFileRoute } from '@tanstack/react-router'
import { buildPrivatePageHead } from '~/lib/seo/meta'
import { m } from '~/paraglide/messages'
import { PasswordResetPage } from './-components/password-reset-page'

export const Route = createFileRoute('/_public__root/_default/password/reset')({
  component: PasswordResetPage,
  head: () => {
    return buildPrivatePageHead(m.auth_reset_password_page_title())
  }
})
