import { initBotId } from 'botid/client/core'
import { hydrateRoot } from 'react-dom/client'
import { z } from 'zod'
import { StartClient } from '@tanstack/react-start/client'
import { MEME_EXPORT_FILE_SERVER_FN } from '~/constants/export-guard'
import { clientEnv } from '~/env/client'
import { matchIsMemePathname } from '~/helpers/pathname'
import { documentLocale } from '~/lib/document-locale'
import { captureInstallPrompt } from '~/lib/install-app'
import { runInBackground } from '~/lib/main-thread'
import {
  keepEarlyErrors,
  loadSentry,
  reportReactError
} from '~/lib/sentry-client'
import { registerServiceWorker } from '~/lib/service-worker'
import { reloadOnStaleChunk } from '~/lib/stale-chunk-reload'
import { downloadHls, preloadHls } from '~/lib/video'
import { setLocale, type Locale } from '~/paraglide/runtime'

keepEarlyErrors()

if (clientEnv.VITE_VERCEL_ENV !== 'development') {
  initBotId({
    protect: [{ path: MEME_EXPORT_FILE_SERVER_FN.path, method: 'GET' }]
  })
}

reloadOnStaleChunk()

if (matchIsMemePathname(window.location.pathname)) {
  downloadHls()
}

runInBackground(preloadHls)
registerServiceWorker()
captureInstallPrompt()

const ZOD_LOCALE_IMPORTS = {
  fr: () => {
    return import('zod/v4/locales/fr.js')
  },
  en: () => {
    return import('zod/v4/locales/en.js')
  }
} as const satisfies Record<
  Locale,
  () => Promise<{ default: () => { localeError: z.core.$ZodErrorMap } }>
>

const configureZodLocale = async () => {
  const zodLocaleModule = await ZOD_LOCALE_IMPORTS[documentLocale]()
  z.config(zodLocaleModule.default())
}

void Promise.allSettled([configureZodLocale()])

const hydrate = async () => {
  if (!('URLPattern' in globalThis)) {
    await import('urlpattern-polyfill')
  }

  void setLocale(documentLocale, { reload: false })

  hydrateRoot(document, <StartClient />, {
    onUncaughtError: reportReactError,
    onRecoverableError: reportReactError
  })
}

void hydrate()
runInBackground(loadSentry)
