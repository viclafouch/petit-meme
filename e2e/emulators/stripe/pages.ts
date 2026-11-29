import { http, HttpResponse } from 'msw/http'
import type { Stripe } from 'stripe'
import { HTTP_STATUS } from '~/constants/http'
import { formatAmount } from './catalog'
import type { StripeState } from './state'

const CHECKOUT_PAGE_TITLE = 'Stripe Checkout (e2e emulator)'
const PORTAL_PAGE_TITLE = 'Stripe billing portal (e2e emulator)'

const HTML_ESCAPES = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;']
])

const escapeHtml = (text: string) => {
  return text.replaceAll(/[&<>"']/gu, (character) => {
    return HTML_ESCAPES.get(character) ?? character
  })
}

const renderLink = (href: string | null, label: string) => {
  return href === null
    ? ''
    : `<p><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></p>`
}

const answerPage = (
  title: string,
  body: string,
  status: number = HTTP_STATUS.OK
) => {
  return HttpResponse.html(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(title)}</h1>
      ${body}
    </main>
  </body>
</html>`,
    { status }
  )
}

const renderLineItem = (
  { description, amount_total: amountTotal, currency, price }: Stripe.LineItem,
  locale: string
) => {
  const interval = price?.recurring?.interval
  const amount = formatAmount(amountTotal, currency, locale)
  const period = interval === undefined ? '' : ` per ${interval}`

  return `<li>${escapeHtml(`${description ?? ''}: ${amount}${period}`)}</li>`
}

const serveCheckoutPage = (state: StripeState) => {
  return http.get('/c/pay/:sessionId', ({ params }) => {
    const stored = state.checkoutSessions.get(String(params.sessionId))

    if (stored === undefined) {
      return answerPage(
        CHECKOUT_PAGE_TITLE,
        '<p>This Checkout Session does not exist.</p>',
        HTTP_STATUS.NOT_FOUND
      )
    }

    const { session, lineItems } = stored
    const items = lineItems.data
      .map((lineItem) => {
        return renderLineItem(lineItem, session.locale ?? 'en')
      })
      .join('')

    return answerPage(
      CHECKOUT_PAGE_TITLE,
      `<ul>${items}</ul><p>${escapeHtml(`Status: ${session.status ?? 'open'}`)}</p>${renderLink(session.cancel_url, 'Back')}`
    )
  })
}

const servePortalPage = (state: StripeState) => {
  return http.get('/p/session/:portalSessionId', ({ params }) => {
    const portalSession = state.portalSessions.get(
      String(params.portalSessionId)
    )

    if (portalSession === undefined) {
      return answerPage(
        PORTAL_PAGE_TITLE,
        '<p>This portal session does not exist.</p>',
        HTTP_STATUS.NOT_FOUND
      )
    }

    return answerPage(
      PORTAL_PAGE_TITLE,
      `<p>${escapeHtml(`Customer ${portalSession.customer}`)}</p>${renderLink(portalSession.return_url, 'Return')}`
    )
  })
}

export const buildHostedPageHandlers = (state: StripeState) => {
  return [serveCheckoutPage(state), servePortalPage(state)]
}
