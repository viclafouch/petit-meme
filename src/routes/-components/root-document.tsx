import React from 'react'
import { LazyMotion, MotionConfig } from 'motion/react'
import {
  ClientOnly,
  getRouteApi,
  HeadContent,
  ScriptOnce,
  Scripts,
  useMatch
} from '@tanstack/react-router'
import { DialogOutlet, DialogProvider } from '~/components/app/dialog-provider'
import { ThemeProvider } from '~/components/app/theme-provider'
import { CookieBanner } from '~/components/cookie-consent/cookie-banner'
import { CookieConsentProvider } from '~/components/cookie-consent/cookie-provider'
import { CookieSettings } from '~/components/cookie-consent/cookie-settings'
import { Toaster } from '~/components/ui/sonner'
import { clientEnv } from '~/env/client'
import { BUNNY_ORIGIN } from '~/lib/bunny-public-urls'
import { lazyComponent } from '~/lib/lazy-component'
import { m } from '~/paraglide/messages'
import { getLocale, getTextDirection } from '~/paraglide/runtime'
import { WebAnalytics } from './web-analytics'

const rootRouteApi = getRouteApi('__root__')

const loadMotionFeatures = async () => {
  const { motionFeatures } = await import('~/lib/motion-features')

  return motionFeatures
}

const DevToolbar = import.meta.env.DEV
  ? lazyComponent(async () => {
      const devToolbarModule =
        await import('~/components/dev-toolbar/dev-toolbar')

      return devToolbarModule.DevToolbar
    })
  : null

type RootDocumentProps = {
  children: React.ReactNode
}

export const RootDocument = ({ children }: RootDocumentProps) => {
  const { _storedTheme, _consentState } = rootRouteApi.useLoaderData()
  const embedMatch = useMatch({ from: '/embed/$memeId', shouldThrow: false })
  const adminMatch = useMatch({ from: '/admin', shouldThrow: false })
  const documentTheme = adminMatch ? 'dark' : _storedTheme

  return (
    <html lang={getLocale()} suppressHydrationWarning dir={getTextDirection()}>
      <head>
        <meta name="algolia-site-verification" content="57C07DF31C29F6D0" />
        <link rel="preconnect" href={BUNNY_ORIGIN} />
        <HeadContent />
      </head>
      <body>
        <ScriptOnce>
          {`document.documentElement.className = ${JSON.stringify(documentTheme)};`}
        </ScriptOnce>
        <MotionConfig reducedMotion="user">
          <LazyMotion features={loadMotionFeatures} strict>
            <ThemeProvider initialTheme={_storedTheme}>
              <CookieConsentProvider storedConsent={_consentState}>
                <DialogProvider>
                  {children}
                  <DialogOutlet />
                  <ClientOnly>
                    <Toaster
                      richColors
                      closeButton
                      toastOptions={{ closeButtonAriaLabel: m.common_close() }}
                      offset={{ bottom: 'var(--toast-offset-bottom)' }}
                      mobileOffset={{ bottom: 'var(--toast-offset-bottom)' }}
                    />
                  </ClientOnly>
                  {embedMatch ? null : (
                    <ClientOnly>
                      <CookieBanner />
                    </ClientOnly>
                  )}
                  <CookieSettings />
                  {DevToolbar ? (
                    <ClientOnly>
                      <React.Suspense>
                        <DevToolbar />
                      </React.Suspense>
                    </ClientOnly>
                  ) : null}
                  {clientEnv.VITE_VERCEL_ENV === 'production' ? (
                    <WebAnalytics />
                  ) : null}
                </DialogProvider>
              </CookieConsentProvider>
            </ThemeProvider>
          </LazyMotion>
        </MotionConfig>
        <Scripts />
      </body>
    </html>
  )
}
