import { z } from 'zod'

const LOOPBACK_HOSTNAME = '127.0.0.1'

const matchIsBunnyOrigin = (value: string) => {
  if (!URL.canParse(value)) {
    return false
  }

  const { origin, protocol, hostname } = new URL(value)

  if (origin !== value) {
    return false
  }

  if (protocol === 'https:') {
    return hostname.endsWith('.petit-meme.io')
  }

  return protocol === 'http:' && hostname === LOOPBACK_HOSTNAME
}

const bunnyOriginSchema = z
  .url()
  .refine(
    matchIsBunnyOrigin,
    'A pull zone origin under petit-meme.io, or the loopback e2e emulator'
  )

export const clientEnvSchema = {
  VITE_SITE_URL: z.url(),
  VITE_BUNNY_ORIGIN: bunnyOriginSchema,
  VITE_BUNNY_IMAGES_ORIGIN: bunnyOriginSchema,
  VITE_ALGOLIA_APP_ID: z.string(),
  VITE_ALGOLIA_INSIGHTS_KEY: z.string(),
  VITE_ALGOLIA_INDEX: z.string(),
  VITE_ALGOLIA_ORIGIN: z.url().optional(),
  VITE_SENTRY_DSN: z.url()
}
