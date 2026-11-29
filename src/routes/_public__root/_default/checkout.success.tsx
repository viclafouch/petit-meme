import { createFileRoute } from '@tanstack/react-router'
import { buildPrivatePageHead } from '~/lib/seo/meta'
import { m } from '~/paraglide/messages'
import { CheckoutSuccessPage } from './-components/checkout-success-page'

export const Route = createFileRoute(
  '/_public__root/_default/checkout/success'
)({
  component: CheckoutSuccessPage,
  head: () => {
    return buildPrivatePageHead(m.checkout_success_title())
  }
})
