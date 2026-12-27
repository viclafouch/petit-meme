import { Stripe } from 'stripe'
import { USER_EMAIL_RECIPIENT_SELECT } from '~/constants/user'
import { prismaClient } from '~/db/client.server'
import { ActivityEventType, type UserLocale } from '~/db/generated/prisma/enums'
import { CONTACT_EMAIL } from '~/emails/constants'
import { PaymentFailedEmail } from '~/emails/payment-failed-email'
import { PaymentReceivedEmail } from '~/emails/payment-received-email'
import { emailSubjects } from '~/emails/subjects'
import { SubscriptionConfirmedEmail } from '~/emails/subscription-confirmed-email'
import { SubscriptionEndedEmail } from '~/emails/subscription-ended-email'
import { formatCentsToEuros } from '~/helpers/number'
import {
  formatPaymentAmount,
  formatPaymentReceivedTitle
} from '~/helpers/payment-received'
import {
  countRenewalsUntil,
  getPaymentKind,
  getSubscriptionPriceCents,
  matchHasBeenPaid,
  matchIsYearlyInterval
} from '~/helpers/subscription'
import { buildSubscriptionHistory } from '~/helpers/subscription-history'
import { stripeLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import { buildUrl } from '~/lib/seo/url'
import { recordActivityEvent } from '~/server/activity/activity.server'
import { sendEmailInBackground } from '~/server/platforms/resend.server'
import {
  fetchCustomerBilling,
  getExpandableId,
  getStripeClient,
  type StripePaidInvoice,
  toBillingInvoice
} from '~/server/platforms/stripe.server'

type PaymentFailedEvent = {
  id: string
  data: {
    object: Pick<Stripe.Invoice, 'id' | 'customer' | 'attempt_count'>
  }
}

type PaymentReceivedEvent = {
  data: {
    object: StripePaidInvoice
  }
}

type CheckoutCompletedEvent = {
  data: {
    object: Pick<
      Stripe.Checkout.Session,
      | 'id'
      | 'mode'
      | 'subscription'
      | 'payment_status'
      | 'amount_total'
      | 'total_details'
    >
  }
}

type SubscriptionDeletedEvent = {
  data: {
    object: Pick<Stripe.Subscription, 'id' | 'cancellation_details'>
  }
}

const findSubscriptionRow = (stripeSubscriptionId: string) => {
  return prismaClient.subscription.findFirst({
    where: { stripeSubscriptionId },
    select: {
      referenceId: true,
      plan: true,
      billingInterval: true,
      status: true
    }
  })
}

const findEmailRecipient = (userId: string) => {
  return prismaClient.user.findUnique({
    where: { id: userId },
    select: USER_EMAIL_RECIPIENT_SELECT
  })
}

const matchIsCustomerLoginRefused = (error: unknown) => {
  return error instanceof Stripe.errors.StripeInvalidRequestError
}

const createBillingPortalUrl = async (
  customerId: string,
  locale: UserLocale
) => {
  const { sessions } = getStripeClient().billingPortal
  const portal = {
    customer: customerId,
    return_url: buildUrl('/settings', locale)
  } satisfies Stripe.BillingPortal.SessionCreateParams

  try {
    const { url } = await sessions.create({
      ...portal,
      after_expiration: { type: 'customer_login' }
    })

    return url
  } catch (error) {
    if (!matchIsCustomerLoginRefused(error)) {
      throw error
    }

    captureWithFeature(error, 'stripe-billing-portal')
    const { url } = await sessions.create(portal)

    return url
  }
}

const matchIsRetryOfFailedInvoice = (
  invoice: Pick<Stripe.Invoice, 'attempt_count'>
) => {
  return invoice.attempt_count > 1
}

const notifyPaymentFailed = async (event: PaymentFailedEvent) => {
  const invoice = event.data.object
  const customerId = invoice.customer

  if (typeof customerId !== 'string' || matchIsRetryOfFailedInvoice(invoice)) {
    return
  }

  stripeLogger.warn({ customerId, eventId: event.id }, 'Payment failed')

  const user = await prismaClient.user.findFirst({
    where: { stripeCustomerId: customerId },
    select: USER_EMAIL_RECIPIENT_SELECT
  })

  if (!user) {
    stripeLogger.warn(
      { customerId, eventId: event.id },
      'Payment failed but user not found'
    )
    captureWithFeature(
      new Error(`Payment failed but user not found for customer ${customerId}`),
      'stripe-payment'
    )

    return
  }

  const billingPortalUrl = await createBillingPortalUrl(
    customerId,
    user.locale
  ).catch((error: unknown) => {
    captureWithFeature(error, 'stripe-billing-portal')
    stripeLogger.error(
      { error, customerId, eventId: event.id },
      'Failed to create billing portal session'
    )

    return null
  })

  if (billingPortalUrl === null) {
    return
  }

  sendEmailInBackground({
    to: user.email,
    subject: emailSubjects[user.locale].paymentFailed,
    react: PaymentFailedEmail({
      username: user.name,
      billingPortalUrl,
      locale: user.locale
    }),
    logMessage: 'Sending payment failed email to',
    idempotencyKey: `payment-failed/${invoice.id}`
  })
}

const buildFirstMonthAmount = (
  {
    amount_total: amountTotal,
    total_details: totalDetails
  }: CheckoutCompletedEvent['data']['object'],
  locale: UserLocale
) => {
  const hasDiscount = (totalDetails?.amount_discount ?? 0) > 0

  return hasDiscount && amountTotal !== null
    ? formatCentsToEuros(amountTotal, { locale, minimumFractionDigits: 2 })
    : null
}

const notifySubscriptionConfirmed = async (event: CheckoutCompletedEvent) => {
  const checkoutSession = event.data.object

  if (
    checkoutSession.mode !== 'subscription' ||
    !checkoutSession.subscription ||
    checkoutSession.payment_status === 'unpaid'
  ) {
    return
  }

  const stripeSubscriptionId = getExpandableId(checkoutSession.subscription)
  const subscription = await findSubscriptionRow(stripeSubscriptionId)

  if (!subscription || !matchHasBeenPaid(subscription)) {
    throw new Error(
      `Checkout ${checkoutSession.id} is paid, but the database has not recorded its subscription as paid yet`
    )
  }

  const { referenceId: userId, plan, billingInterval } = subscription

  stripeLogger.info({ userId, plan }, 'Subscription completed')

  const user = await findEmailRecipient(userId)

  if (!user) {
    return
  }

  recordActivityEvent({
    type: ActivityEventType.SUBSCRIPTION,
    actor: { id: userId },
    dedupKey: `subscription/${stripeSubscriptionId}`,
    metadata: { plan, billingInterval }
  })

  const { locale } = user

  sendEmailInBackground({
    to: user.email,
    subject: emailSubjects[locale].subscriptionConfirmed,
    react: SubscriptionConfirmedEmail({
      username: user.name,
      planTitle: 'Premium',
      amount: formatCentsToEuros(getSubscriptionPriceCents(billingInterval), {
        locale
      }),
      firstMonthAmount: buildFirstMonthAmount(checkoutSession, locale),
      isAnnual: matchIsYearlyInterval(billingInterval),
      locale
    }),
    logMessage: 'Sending subscription confirmed email to',
    idempotencyKey: `subscription-confirmed/${stripeSubscriptionId}`
  })
}

const notifySubscriptionEnded = async (event: SubscriptionDeletedEvent) => {
  const stripeSubscription = event.data.object
  const subscription = await findSubscriptionRow(stripeSubscription.id)

  if (!subscription) {
    return
  }

  if (subscription.status !== 'canceled') {
    throw new Error(
      `Subscription ${stripeSubscription.id} is deleted in Stripe, but still ${subscription.status} in the database`
    )
  }

  if (stripeSubscription.cancellation_details?.reason !== 'payment_failed') {
    return
  }

  const userId = subscription.referenceId

  stripeLogger.info(
    { userId, subscriptionId: stripeSubscription.id },
    'Subscription ended for non-payment'
  )

  const user = await findEmailRecipient(userId)

  if (!user) {
    return
  }

  sendEmailInBackground({
    to: user.email,
    subject: emailSubjects[user.locale].subscriptionEnded,
    react: SubscriptionEndedEmail({
      username: user.name,
      locale: user.locale
    }),
    logMessage: 'Sending subscription ended email to',
    idempotencyKey: `subscription-ended/${stripeSubscription.id}`
  })
}

const notifyPaymentReceived = async (event: PaymentReceivedEvent) => {
  const invoice = event.data.object
  const customerId = invoice.customer

  if (typeof customerId !== 'string' || invoice.amount_paid === 0) {
    return
  }

  const payment = toBillingInvoice(invoice)
  const [billing, user] = await Promise.all([
    fetchCustomerBilling(customerId),
    prismaClient.user.findFirst({
      where: { stripeCustomerId: customerId },
      select: { id: true, name: true, email: true }
    })
  ])
  const invoices = [
    payment,
    ...billing.invoices.filter((paidInvoice) => {
      return paidInvoice.id !== payment.id
    })
  ]
  const history = buildSubscriptionHistory({
    subscriptions: billing.subscriptions,
    invoices
  })
  const subscription = billing.subscriptions.find((candidate) => {
    return candidate.id === payment.subscriptionId
  })
  const kind = getPaymentKind(payment.billingReason)
  const renewalCount = countRenewalsUntil(invoices, payment)
  const customerName =
    user?.name ?? invoice.customer_name ?? invoice.customer_email ?? customerId

  stripeLogger.info(
    { customerId, invoiceId: invoice.id, kind, renewalCount },
    'Payment received'
  )

  sendEmailInBackground({
    to: CONTACT_EMAIL,
    subject: `${formatPaymentReceivedTitle({ kind, renewalCount })} : ${formatPaymentAmount(payment.amountPaidCents)} de ${customerName}`,
    react: PaymentReceivedEmail({
      kind,
      renewalCount,
      amountCents: payment.amountPaidCents,
      interval: subscription?.interval ?? null,
      customer: {
        name: customerName,
        email: user?.email ?? invoice.customer_email,
        userId: user?.id ?? null
      },
      history: {
        customerSince: history.customerSince,
        paidMonthCount: history.paidMonthCount,
        collectedCents: history.collectedCents
      }
    }),
    logMessage: 'Sending payment received email to',
    idempotencyKey: `payment-received/${invoice.id}`
  })
}

const dispatchStripeEvent = async (event: Stripe.Event) => {
  if (event.type === 'checkout.session.completed') {
    await notifySubscriptionConfirmed(event)
  }

  if (event.type === 'customer.subscription.deleted') {
    await notifySubscriptionEnded(event)
  }

  if (event.type === 'invoice.payment_failed') {
    await notifyPaymentFailed(event)
  }

  if (event.type === 'invoice.paid') {
    await notifyPaymentReceived(event)
  }
}

export const notifyStripeEvent = async (event: Stripe.Event) => {
  stripeLogger.debug(
    { eventType: event.type, eventId: event.id },
    'Stripe event received'
  )

  try {
    await dispatchStripeEvent(event)
  } catch (error) {
    stripeLogger.error(
      { error, eventType: event.type, eventId: event.id },
      'Stripe event failed, Stripe retries it'
    )
    captureWithFeature(error, 'stripe-webhook')

    throw error
  }
}
