import { z } from 'zod'
import { createEnv } from '@t3-oss/env-core'
import { IS_TEST } from '~/constants/env'
import { clientEnvSchema } from './client-schema'

// oxlint-disable-next-line node/no-process-env, viclafouch/env-file -- this module checks every client variable. Outside Vite, such as in the email preview, they come from the process environment
const runtimeEnv: Partial<ImportMetaEnv> = import.meta.env ?? process.env

export const clientEnv = createEnv({
  clientPrefix: 'VITE_',
  client: {
    ...clientEnvSchema,
    VITE_VERCEL_ENV: z
      .enum(['production', 'preview', 'development'])
      .default('development'),
    VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG: z.string().optional()
  },
  runtimeEnvStrict: {
    VITE_SITE_URL: runtimeEnv.VITE_SITE_URL,
    VITE_BUNNY_ORIGIN: runtimeEnv.VITE_BUNNY_ORIGIN,
    VITE_BUNNY_IMAGES_ORIGIN: runtimeEnv.VITE_BUNNY_IMAGES_ORIGIN,
    VITE_ALGOLIA_APP_ID: runtimeEnv.VITE_ALGOLIA_APP_ID,
    VITE_ALGOLIA_INSIGHTS_KEY: runtimeEnv.VITE_ALGOLIA_INSIGHTS_KEY,
    VITE_ALGOLIA_INDEX: runtimeEnv.VITE_ALGOLIA_INDEX,
    VITE_ALGOLIA_ORIGIN: runtimeEnv.VITE_ALGOLIA_ORIGIN,
    VITE_SENTRY_DSN: runtimeEnv.VITE_SENTRY_DSN,
    VITE_VERCEL_ENV: runtimeEnv.VITE_VERCEL_ENV,
    VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG:
      runtimeEnv.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG
  },
  emptyStringAsUndefined: true,
  skipValidation: IS_TEST
})
