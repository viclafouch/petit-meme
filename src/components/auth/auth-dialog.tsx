import React from 'react'
import { CircleExclamationPoint } from 'lucide-react'
import type { WithDialog } from '~/@types/dialog'
import {
  Dialog,
  DialogContent,
  DialogTitle
} from '~/components/animate-ui/base/dialog'
import { LastLoginBadge } from '~/components/auth/last-login-badge'
import { LoginForm } from '~/components/auth/login-form'
import { SignupForm } from '~/components/auth/signup-form'
import { useLastLoginMethod } from '~/components/auth/use-last-login-method'
import { DiscordIcon } from '~/components/icon/discord'
import { XTwitterIcon } from '~/components/icon/x-twitter'
import { Alert, AlertDescription } from '~/components/ui/alert'
import { Button } from '~/components/ui/button'
import {
  Tabs,
  TabsContent,
  TabsIndicator,
  TabsList,
  TabsTrigger
} from '~/components/ui/tabs'
import type { AuthProviderId } from '~/constants/auth'
import { authClient } from '~/lib/auth-client'
import { getAuthErrorMessage } from '~/lib/auth-errors'
import { captureWithFeature } from '~/lib/sentry'
import { m } from '~/paraglide/messages'

type AuthType = 'login' | 'signup'

const matchIsAuthType = (value: unknown): value is AuthType => {
  return value === 'login' || value === 'signup'
}

type SocialProvider = {
  id: Exclude<AuthProviderId, 'credential'>
  icon: React.ComponentType<React.ComponentProps<'svg'>>
  label: () => string
  errorMessage: () => string
}

const ANIMATED_TAB_CONTENT_CLASS =
  '[grid-area:1/1] transition-[height,opacity] duration-300 ease-in-out data-starting-style:h-0 data-starting-style:overflow-hidden data-starting-style:opacity-0 data-ending-style:h-0 data-ending-style:overflow-hidden data-ending-style:opacity-0'

const AUTH_TAB_TRIGGER_CLASS =
  'relative z-1 flex-1 transition-colors duration-300 data-active:bg-transparent group-data-[variant=default]/tabs-list:data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-transparent'

const SOCIAL_PROVIDERS = [
  {
    id: 'twitter',
    icon: XTwitterIcon,
    label: () => {
      return m.auth_continue_with_x()
    },
    errorMessage: () => {
      return m.auth_twitter_error()
    }
  },
  {
    id: 'discord',
    icon: DiscordIcon,
    label: () => {
      return m.auth_continue_with_discord()
    },
    errorMessage: () => {
      return m.auth_discord_error()
    }
  }
] as const satisfies readonly SocialProvider[]

const signInWithSocial = async (
  provider: (typeof SOCIAL_PROVIDERS)[number]
) => {
  try {
    await authClient.signIn.social({
      provider: provider.id,
      callbackURL: `${globalThis.location.pathname}${globalThis.location.search}`
    })

    return null
  } catch (error) {
    captureWithFeature(error, `sign-in-${provider.id}`)

    return error instanceof Error
      ? getAuthErrorMessage(error.message)
      : provider.errorMessage()
  }
}

type AuthDialogProps = WithDialog

export const AuthDialog = ({ open, onOpenChange }: AuthDialogProps) => {
  const [authType, setAuthType] = React.useState<AuthType>('login')
  const [socialErrorMessage, setSocialErrorMessage] = React.useState<
    string | null
  >(null)
  const lastLoginMethod = useLastLoginMethod()

  const handleSocialSignIn = async (
    provider: (typeof SOCIAL_PROVIDERS)[number]
  ) => {
    setSocialErrorMessage(null)
    setSocialErrorMessage(await signInWithSocial(provider))
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setSocialErrorMessage(null)
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="max-h-(--max-height-dvh-90) max-w-lg overflow-y-auto overscroll-contain p-4 sm:p-6">
        <div className="flex w-full flex-col items-center gap-y-3 sm:gap-y-5">
          <img
            src="/images/petit-meme-logo.png"
            alt=""
            className="size-10 sm:size-14"
            aria-hidden="true"
          />
          <DialogTitle className="text-center text-lg font-semibold tracking-normal text-foreground sm:text-xl">
            {m.auth_welcome_title()}
          </DialogTitle>
          <Tabs
            value={authType}
            onValueChange={(value) => {
              if (matchIsAuthType(value)) {
                setAuthType(value)
              }
            }}
            className="w-full"
          >
            <TabsList className="relative w-full">
              <TabsIndicator className="rounded-md bg-background shadow-xs duration-300 ease-in-out dark:border dark:border-input dark:bg-white/7" />
              <TabsTrigger value="login" className={AUTH_TAB_TRIGGER_CLASS}>
                {m.auth_login_title()}
              </TabsTrigger>
              <TabsTrigger value="signup" className={AUTH_TAB_TRIGGER_CLASS}>
                {m.auth_create_account()}
              </TabsTrigger>
            </TabsList>
            <div className="grid pt-4 interpolate-size-keywords">
              <TabsContent
                keepMounted
                value="login"
                className={ANIMATED_TAB_CONTENT_CLASS}
              >
                <LoginForm
                  onOpenChange={onOpenChange}
                  lastLoginMethod={lastLoginMethod}
                />
              </TabsContent>
              <TabsContent
                keepMounted
                value="signup"
                className={ANIMATED_TAB_CONTENT_CLASS}
              >
                <SignupForm />
              </TabsContent>
            </div>
          </Tabs>
          <div className="relative w-full text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:flex after:items-center after:border-t after:border-border">
            <span className="relative z-10 bg-background px-2 text-muted-foreground">
              {m.auth_or()}
            </span>
          </div>
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            {SOCIAL_PROVIDERS.map((provider) => {
              const isLastUsed = lastLoginMethod === provider.id

              return (
                <Button
                  key={provider.id}
                  variant="outline"
                  className="relative w-full"
                  onClick={() => {
                    void handleSocialSignIn(provider)
                  }}
                >
                  <provider.icon />
                  {provider.label()}
                  {isLastUsed ? <LastLoginBadge /> : null}
                </Button>
              )
            })}
          </div>
          {socialErrorMessage ? (
            <Alert variant="destructive">
              <CircleExclamationPoint />
              <AlertDescription>{socialErrorMessage}</AlertDescription>
            </Alert>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
