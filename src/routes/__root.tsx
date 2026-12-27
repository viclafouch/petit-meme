/// <reference types="vite/client" />
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext } from '@tanstack/react-router'
import appCss from '~/styles.css?url'
import { SITE_NAME } from '~/constants/branding'
import {
  APP_ICON_SIZE,
  APPLE_SPLASH_SCREEN_VIEWPORTS,
  VIEWPORT_CONTENT,
  WEB_APP_THEME_COLOR
} from '~/constants/pwa'
import { LLMS_PATHNAME } from '~/constants/seo'
import { buildAppIconPathname, buildAppIconSizes } from '~/helpers/app-icon'
import { matchIsAnalyticsConsented } from '~/helpers/cookie-consent'
import { buildSplashScreenSize } from '~/helpers/web-app-assets'
import { ensureAlgoliaUserToken } from '~/lib/algolia-user-token'
import { getConsentState } from '~/lib/cookie-consent'
import { getStoredTheme } from '~/lib/theme'
import { getLocale, localizeHref } from '~/paraglide/runtime'
import { getAuthUserQueryOpts } from '~/queries/auth'
import type { getAuthUser } from '~/server/auth/auth.functions'
import { RootComponent } from './-components/root-component'
import { RootErrorComponent } from './-components/root-error-component'

const SPLASH_SCREEN_ORIENTATIONS = ['portrait', 'landscape'] as const

const buildAppleSplashScreenLinks = () => {
  return APPLE_SPLASH_SCREEN_VIEWPORTS.flatMap((viewport) => {
    const screen = `screen and (device-width: ${viewport.width}px) and (device-height: ${viewport.height}px) and (-webkit-device-pixel-ratio: ${viewport.pixelRatio})`

    return SPLASH_SCREEN_ORIENTATIONS.map((orientation) => {
      return {
        rel: 'apple-touch-startup-image',
        media: `${screen} and (orientation: ${orientation})`,
        href: `/images/splash/${orientation}-${buildSplashScreenSize(viewport, orientation)}.png`
      }
    })
  })
}

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
  user: Awaited<ReturnType<typeof getAuthUser>>
}>()({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.query(getAuthUserQueryOpts())

    return { user }
  },
  loader: async () => {
    const consentState = getConsentState()

    if (matchIsAnalyticsConsented(consentState)) {
      ensureAlgoliaUserToken()
    }

    return {
      _storedTheme: getStoredTheme(),
      _consentState: consentState
    }
  },
  head: ({ loaderData }) => {
    return {
      meta: [
        { charSet: 'utf8' },
        {
          name: 'theme-color',
          content: WEB_APP_THEME_COLOR
        },
        {
          name: 'color-scheme',
          content: loaderData?._storedTheme ?? 'dark light'
        },
        {
          name: 'robots',
          content: 'index,follow,max-video-preview:-1,max-image-preview:large'
        },
        {
          httpEquiv: 'Content-Language',
          content: getLocale()
        },
        {
          name: 'mobile-web-app-capable',
          content: 'yes'
        },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: SITE_NAME },
        { name: 'application-name', content: SITE_NAME },
        { name: 'format-detection', content: 'telephone=no' },
        { name: 'viewport', content: VIEWPORT_CONTENT },
        { name: 'text-scale', content: 'scale' }
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        {
          rel: 'describedby',
          type: 'text/plain',
          href: localizeHref(LLMS_PATHNAME)
        },
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        {
          rel: 'icon',
          href: '/favicon-32x32.png',
          sizes: '32x32',
          type: 'image/png'
        },
        {
          rel: 'icon',
          href: '/favicon-16x16.png',
          sizes: '16x16',
          type: 'image/png'
        },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        ...[APP_ICON_SIZE.small, APP_ICON_SIZE.large].map((size) => {
          return {
            rel: 'icon',
            href: buildAppIconPathname(size, 'any'),
            sizes: buildAppIconSizes(size),
            type: 'image/png'
          }
        }),
        {
          rel: 'manifest',
          href: localizeHref('/manifest.json'),
          crossOrigin: 'use-credentials'
        },
        ...buildAppleSplashScreenLinks()
      ]
    }
  },
  component: RootComponent,
  errorComponent: RootErrorComponent
})
