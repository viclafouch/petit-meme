import dotenv from 'dotenv'
import { z } from 'zod'
import { clientEnvSchema } from '~/env/client-schema'
import { serverEnvSchema } from '~/env/server-schema.server'
import type { E2eRoleName } from './constants'

const E2E_ENV_SCHEMA = z.object({
  ...serverEnvSchema,
  ...clientEnvSchema,
  STRIPE_API_ORIGIN: z.url(),
  VITE_ALGOLIA_ORIGIN: z.url(),
  CRON_SECRET: z.string(),
  ANTHROPIC_API_ORIGIN: z.url(),
  RESEND_API_ORIGIN: z.url(),
  E2E_VIDEO_BUNNY_ID: z.uuid()
})

const parsedE2eEnv = E2E_ENV_SCHEMA.safeParse(
  dotenv.config({
    path: '.env.e2e',
    override: true,
    quiet: true
  }).parsed
)

if (!parsedE2eEnv.success) {
  throw new Error(`.env.e2e is invalid: ${z.prettifyError(parsedE2eEnv.error)}`)
}

export const E2E_ENV = parsedE2eEnv.data

export const E2E_BASE_URL = E2E_ENV.VITE_SITE_URL
export const E2E_AUTH_SECRET = E2E_ENV.BETTER_AUTH_SECRET
export const E2E_BUNNY_ORIGIN = E2E_ENV.VITE_BUNNY_ORIGIN
export const E2E_BUNNY_IMAGES_ORIGIN = E2E_ENV.VITE_BUNNY_IMAGES_ORIGIN
export const E2E_BUNNY_TOKEN_AUTH_KEY = E2E_ENV.BUNNY_TOKEN_AUTH_KEY
export const E2E_BUNNY_ORIGINAL_ACCESS_KEY = E2E_ENV.BUNNY_ORIGINAL_ACCESS_KEY
export const { E2E_VIDEO_BUNNY_ID } = E2E_ENV
export const E2E_CRON_SECRET = E2E_ENV.CRON_SECRET
export const E2E_STRIPE_ORIGIN = E2E_ENV.STRIPE_API_ORIGIN
export const E2E_ALGOLIA_ORIGIN = E2E_ENV.VITE_ALGOLIA_ORIGIN
export const E2E_STRIPE_WEBHOOK_SECRET = E2E_ENV.STRIPE_WEBHOOK_SECRET
export const E2E_STRIPE_PRICE_IDS = {
  monthly: E2E_ENV.STRIPE_MONTHLY_PRICE_ID,
  yearly: E2E_ENV.STRIPE_ANNUAL_PRICE_ID
}

// oxlint-disable-next-line node/no-process-env -- the e2e env boundary reads the CI flag that GitHub Actions sets
export const IS_CI = Boolean(process.env.CI)

export const matchIsE2eDatabaseInUse = () => {
  // oxlint-disable-next-line node/no-process-env -- the e2e env boundary checks the DATABASE_URL that Prisma reads
  return process.env.DATABASE_URL === E2E_ENV.DATABASE_URL
}

export const resolveStorageStatePath = (roleName: E2eRoleName) => {
  return `e2e/.auth/${roleName}.json`
}
