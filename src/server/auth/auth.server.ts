import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { admin, lastLoginMethod } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { z } from 'zod'
import { stripe } from '@better-auth/stripe'
import { prismaAdapter } from '@prisma/orm-better-auth'
import { createServerOnlyFn } from '@tanstack/react-start'
import { waitUntil } from '@vercel/functions'
import {
  AUTH_BASE_PATH,
  AUTH_RATE_LIMIT,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH
} from '~/constants/auth'
import { type BillingPeriod, PREMIUM_PLAN_NAME } from '~/constants/plan'
import {
  FIVE_MINUTES_IN_SECONDS,
  ONE_HOUR_IN_SECONDS,
  SEVEN_DAYS_IN_SECONDS
} from '~/constants/time'
import { db } from '~/db/client.server'
import { ActivityEventType, UserLocale } from '~/db/enums'
import { EmailVerification } from '~/emails/email-verification'
import { PasswordChangedEmail } from '~/emails/password-changed-email'
import { ResetPassword } from '~/emails/reset-password'
import { emailSubjects } from '~/emails/subjects'
import { WelcomeEmail } from '~/emails/welcome-email'
import { resolveTrustedOrigins } from '~/env/deployment-url'
import {
  matchIsDeployed,
  matchIsProductionDeployment,
  serverEnv
} from '~/env/server.server'
import { getAvatarSlotIdForEmail, resolveAvatarPath } from '~/helpers/avatar'
import { formatDate } from '~/helpers/date'
import { boundProviderName } from '~/helpers/user-name'
import { authLogger } from '~/lib/logger'
import { buildUrl } from '~/lib/seo/url'
import { baseLocale, getLocale } from '~/paraglide/runtime'
import { recordActivityEvent } from '~/server/activity/activity.server'
import {
  guardAuthEndpoints,
  identifySentryUser,
  rejectUnverifiedDiscordEmail
} from '~/server/auth/auth-hooks.server'
import { authRateLimitStorage } from '~/server/auth/auth-rate-limit.server'
import { claimEmailVerificationSend } from '~/server/auth/email-verification-quota.server'
import { buildEmailVerificationPath } from '~/server/auth/email-verification.server'
import {
  sendEmail,
  sendEmailInBackground
} from '~/server/platforms/resend.server'
import { getStripeClient } from '~/server/platforms/stripe.server'
import {
  buildWelcomeOfferParams,
  expireOpenCheckoutSessions
} from '~/server/subscription/stripe-checkout.server'
import {
  buildStripeCustomerCreateParams,
  giveUserLocaleToCheckoutStripeCustomer,
  giveUserLocaleToSignUpStripeCustomer
} from '~/server/subscription/stripe-customer.server'
import { notifyStripeEvent } from '~/server/subscription/stripe-webhook.server'
import { cleanupUserData } from '~/server/user/user.server'

const PASSWORD_CHANGED_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  dateStyle: 'long',
  timeStyle: 'short'
}

const updateUserLastActive = async (userId: string) => {
  try {
    await db.orm.public.User.where({ id: userId }).updateAndCount({
      lastActiveAt: new Date()
    })
  } catch (error) {
    authLogger.error({ error }, 'Failed to update lastActiveAt')
  }
}

type SendVerificationEmail = NonNullable<
  NonNullable<BetterAuthOptions['emailVerification']>['sendVerificationEmail']
>

const sendVerificationEmail: SendVerificationEmail = async ({
  user,
  token
}) => {
  const isSendClaimed = await claimEmailVerificationSend(user.id)

  if (!isSendClaimed) {
    return
  }

  const locale = getLocale()
  const verificationUrl = buildUrl(
    buildEmailVerificationPath({ token, locale })
  )
  authLogger.info({ email: user.email }, 'Sending verification email')
  await sendEmail({
    to: user.email,
    subject: emailSubjects[locale].verifyEmail,
    react: EmailVerification({
      verificationUrl,
      locale
    })
  })
}

const touchUserLastActive = async (session: { userId: string }) => {
  waitUntil(updateUserLastActive(session.userId))
}

const USER_ADDITIONAL_FIELDS = {
  providerAvatar: { type: 'string', required: false, input: false },
  termsAcceptedAt: { type: 'date', required: false, input: false },
  privacyAcceptedAt: { type: 'date', required: false, input: false },
  locale: {
    type: Object.values(UserLocale),
    required: true,
    defaultValue: baseLocale,
    input: false
  },
  premiumGrantedAt: { type: 'date', required: false, input: false }
} as const satisfies NonNullable<
  NonNullable<BetterAuthOptions['user']>['additionalFields']
>

const buildUserCreateData = <
  User extends { email: string; image?: string | null }
>(
  user: User
) => {
  const now = new Date()
  const providerAvatar = user.image ?? null

  return {
    ...user,
    image:
      providerAvatar ?? resolveAvatarPath(getAvatarSlotIdForEmail(user.email)),
    providerAvatar,
    termsAcceptedAt: now,
    privacyAcceptedAt: now,
    locale: getLocale()
  }
}

const CHECKOUT_BODY_SCHEMA = z.object({ annual: z.boolean().optional() })

const toCheckoutBillingPeriod = (body: unknown): BillingPeriod => {
  const result = CHECKOUT_BODY_SCHEMA.safeParse(body)

  return result.success && result.data.annual ? 'yearly' : 'monthly'
}

const getAuthConfig = createServerOnlyFn(() => {
  return betterAuth({
    appName: 'Petit Meme',
    baseURL: serverEnv.VITE_SITE_URL,
    basePath: AUTH_BASE_PATH,
    secret: serverEnv.BETTER_AUTH_SECRET,
    disabledPaths: ['/update-user', '/verify-email'],
    hooks: {
      before: guardAuthEndpoints,
      after: identifySentryUser
    },
    database: prismaAdapter(db),
    session: {
      expiresIn: SEVEN_DAYS_IN_SECONDS,
      updateAge: ONE_HOUR_IN_SECONDS,
      cookieCache: {
        enabled: true,
        maxAge: FIVE_MINUTES_IN_SECONDS,
        version: '1'
      }
    },
    user: {
      additionalFields: USER_ADDITIONAL_FIELDS,
      validateUserInfo: rejectUnverifiedDiscordEmail,
      deleteUser: {
        enabled: true
      }
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      sendResetPassword: async ({ user, url }) => {
        const locale = getLocale()
        authLogger.info({ email: user.email }, 'Password reset requested')
        await sendEmail({
          to: user.email,
          subject: emailSubjects[locale].resetPassword,
          react: ResetPassword({ resetUrl: url, locale })
        })
      },
      onPasswordReset: async ({ user }) => {
        const locale = getLocale()
        authLogger.info({ email: user.email }, 'Password reset completed')
        sendEmailInBackground({
          to: user.email,
          subject: emailSubjects[locale].passwordChanged,
          react: PasswordChangedEmail({
            username: user.name,
            changedAt: formatDate(
              new Date(),
              locale,
              PASSWORD_CHANGED_DATE_OPTIONS
            ),
            locale
          }),
          logMessage: 'Password reset for'
        })
      },
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: ONE_HOUR_IN_SECONDS,
      sendVerificationEmail,
      afterEmailVerification: async (user) => {
        const locale = getLocale()
        authLogger.info({ email: user.email }, 'Email verified')
        sendEmailInBackground({
          to: user.email,
          subject: emailSubjects[locale].welcome,
          react: WelcomeEmail({ username: user.name, locale }),
          logMessage: 'Email verified for',
          idempotencyKey: `welcome/${user.id}`
        })
      }
    },
    socialProviders: {
      twitter: {
        clientId: serverEnv.AUTH_TWITTER_ID,
        clientSecret: serverEnv.AUTH_TWITTER_SECRET,
        mapProfileToUser: (profile) => {
          return { name: boundProviderName(profile.data.name) }
        }
      },
      discord: {
        clientId: serverEnv.AUTH_DISCORD_ID,
        clientSecret: serverEnv.AUTH_DISCORD_SECRET,
        mapProfileToUser: (profile) => {
          return {
            name: boundProviderName(profile.global_name || profile.username)
          }
        }
      }
    },
    rateLimit: {
      ...AUTH_RATE_LIMIT,
      customStorage: authRateLimitStorage,
      enabled: matchIsProductionDeployment()
    },
    advanced: {
      useSecureCookies: matchIsDeployed(),
      ipAddress: {
        ipAddressHeaders: ['x-real-ip']
      },
      database: {
        joins: true
      },
      backgroundTasks: {
        handler: waitUntil
      }
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            return { data: buildUserCreateData(user) }
          },
          after: async (user, context) => {
            recordActivityEvent({
              type: ActivityEventType.SIGNUP,
              actor: { id: user.id },
              headers: context?.headers
            })
          }
        },
        delete: {
          before: async (user) => {
            const dbUser = await db.orm.public.User.whereUnique({
              id: user.id
            })
              .select('locale')
              .firstOrThrow()

            await cleanupUserData({
              userId: user.id,
              email: user.email,
              name: user.name,
              locale: dbUser.locale
            })
          }
        }
      },
      session: {
        create: { after: touchUserLastActive },
        update: { after: touchUserLastActive }
      }
    },
    trustedOrigins: resolveTrustedOrigins(serverEnv),
    plugins: [
      admin({ defaultRole: 'user' }),
      lastLoginMethod(),
      stripe({
        stripeClient: getStripeClient(),
        stripeWebhookSecret: serverEnv.STRIPE_WEBHOOK_SECRET,
        createCustomerOnSignUp: true,
        getCustomerCreateParams: buildStripeCustomerCreateParams,
        onCustomerCreate: async ({ stripeCustomer, user }) => {
          await giveUserLocaleToSignUpStripeCustomer({
            stripeClient: getStripeClient(),
            stripeCustomer,
            user
          })
        },
        subscription: {
          enabled: true,
          plans: [
            {
              name: PREMIUM_PLAN_NAME,
              priceId: serverEnv.STRIPE_MONTHLY_PRICE_ID,
              annualDiscountPriceId: serverEnv.STRIPE_ANNUAL_PRICE_ID
            }
          ],
          getCheckoutSessionParams: async (
            { user, subscription },
            _request,
            endpointContext
          ) => {
            if (subscription.stripeCustomerId) {
              await expireOpenCheckoutSessions({
                stripeClient: getStripeClient(),
                customerId: subscription.stripeCustomerId
              })
            }

            return {
              params: await buildWelcomeOfferParams({
                user,
                billingPeriod: toCheckoutBillingPeriod(endpointContext.body)
              })
            }
          },
          onSubscriptionComplete: async (
            { subscription, stripeSubscription },
            endpointContext
          ) => {
            await giveUserLocaleToCheckoutStripeCustomer({
              stripeClient: getStripeClient(),
              endpointContext,
              userId: subscription.referenceId,
              stripeSubscription
            })
          }
        },
        onEvent: notifyStripeEvent
      }),
      tanstackStartCookies()
    ]
  })
})

export const auth = getAuthConfig()

export const findFreshSession = (headers: Headers) => {
  return auth.api.getSession({ headers, query: { disableCookieCache: true } })
}

export const findCachedSession = (headers: Headers) => {
  return auth.api.getSession({ headers }).catch(() => {
    return null
  })
}
