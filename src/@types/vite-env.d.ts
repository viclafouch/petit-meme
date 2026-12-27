/// <reference types="vite/client" />

interface ViteTypeOptions {
  strictImportMetaEnv: unknown
}

interface ImportMetaEnv {
  readonly VITE_SITE_URL: string | undefined
  readonly VITE_BUNNY_ORIGIN: string | undefined
  readonly VITE_BUNNY_IMAGES_ORIGIN: string | undefined
  readonly VITE_ALGOLIA_APP_ID: string | undefined
  readonly VITE_ALGOLIA_INSIGHTS_KEY: string | undefined
  readonly VITE_ALGOLIA_INDEX: string | undefined
  readonly VITE_ALGOLIA_ORIGIN: string | undefined
  readonly VITE_SENTRY_DSN: string | undefined
  readonly VITE_VERCEL_ENV: string | undefined
  readonly VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG: string | undefined
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const HLS_CHUNK_URL: string
