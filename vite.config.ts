import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { nitro } from 'nitro/vite'
import { defineConfig, loadEnv, type Rolldown, type UserConfig } from 'vite'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { prismaVitePlugin } from '@prisma/orm-postgres/vite-plugin-contract-emit'
import { sentryTanstackStart } from '@sentry/tanstackstart-react/vite'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { TanStackNitroPWAPlugin } from '@vite-pwa/tanstack/vite/nitro'
import react from '@vitejs/plugin-react'
import { MEME_EXPORT_FILE_SERVER_FN } from './src/constants/export-guard.ts'
import {
  IMMUTABLE_CACHE_CONTROL,
  REVALIDATE_CACHE_CONTROL,
  WEEKLY_CACHE_CONTROL
} from './src/constants/http.ts'
import {
  MEME_FILL_MAX_DURATION_SECONDS,
  MEME_FILL_PATH
} from './src/constants/meme-fill.ts'
import {
  OFFLINE_ICON_PATHNAME,
  OFFLINE_PAGE_PATH_BY_LOCALE,
  SERVICE_WORKER_PATHNAME
} from './src/constants/pwa.ts'
import { SENTRY_ORG, SENTRY_PROJECT } from './src/constants/sentry.ts'
import {
  OEMBED_ENDPOINT_PATHNAME,
  OG_ENDPOINT_PATHNAME,
  SITEMAP_INDEX_PATHNAME,
  SUB_SITEMAP_PATHNAMES
} from './src/constants/seo.ts'
import { applyDeploymentSiteUrl } from './src/env/deployment-url.ts'
import { hlsChunkUrl } from './vite-plugins/hls-chunk-url.ts'
import { nativeUrlPattern } from './vite-plugins/native-url-pattern.ts'
import { scrollDrivenCssGuard } from './vite-plugins/scroll-driven-css-guard.ts'

const E2E_SENTRY_RELEASE = createHash('sha1').update('e2e').digest('hex')

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
}

const IMMUTABLE_ASSET_HEADERS = {
  ...SECURITY_HEADERS,
  'Cache-Control': IMMUTABLE_CACHE_CONTROL
}

const AVATAR_ASSET_HEADERS = {
  ...SECURITY_HEADERS,
  'Cache-Control': WEEKLY_CACHE_CONTROL
}

const CDN_CACHED_HEADERS = {
  ...SECURITY_HEADERS,
  'Cache-Control': REVALIDATE_CACHE_CONTROL
}

const CDN_CACHED_ROUTES = [
  OG_ENDPOINT_PATHNAME,
  OEMBED_ENDPOINT_PATHNAME,
  SITEMAP_INDEX_PATHNAME,
  ...SUB_SITEMAP_PATHNAMES
]

const cdnCachedRouteRules = Object.fromEntries(
  CDN_CACHED_ROUTES.map((route) => {
    return [route, { headers: CDN_CACHED_HEADERS }]
  })
)

const STATIC_ASSET_ROUTES = [
  '/images/**',
  '/videos/**',
  '/fonts/**',
  '/ffmpeg/**'
]

const staticAssetRouteRules = Object.fromEntries(
  STATIC_ASSET_ROUTES.map((route) => {
    return [route, { headers: IMMUTABLE_ASSET_HEADERS }]
  })
)

const OFFLINE_PAGE_ROBOTS_HEADERS = {
  'X-Robots-Tag': 'noindex'
}

const OFFLINE_PAGE_PATHS = Object.values(OFFLINE_PAGE_PATH_BY_LOCALE)

const offlinePageRouteRules = Object.fromEntries(
  OFFLINE_PAGE_PATHS.map((path) => {
    return [path, { prerender: true, headers: OFFLINE_PAGE_ROBOTS_HEADERS }]
  })
)

const toPublicFilePattern = (pathname: string) => {
  return pathname.slice(1)
}

const INDEX_FILE_SUFFIX = /\/index\.html$/u

const stripIndexHtmlFromPrecacheUrls = async <TEntry extends { url: string }>(
  entries: TEntry[]
) => {
  return {
    manifest: entries.map((entry) => {
      return { ...entry, url: entry.url.replace(INDEX_FILE_SUFFIX, '') }
    }),
    warnings: []
  }
}

const SERVICE_WORKER_PRECACHE_PATTERNS = [
  ...OFFLINE_PAGE_PATHS.map((path) => {
    return `${toPublicFilePattern(path)}/index.html`
  }),
  toPublicFilePattern(OFFLINE_ICON_PATHNAME)
]

const PACKAGES_SHARING_PG_INSTANCE = [/^@prisma\/orm-/u]

const WITHOUT_PREFIX_FILTER = ''

const SERVER_ONLY_PACKAGES = [
  'botid/server',
  '@algolia/client-search',
  '@algolia/recommend',
  '@better-auth/stripe',
  '@google/genai',
  /^@prisma\//u,
  '@tanstack/ai',
  '@tanstack/ai-anthropic',
  '@tanstack/ai-gemini',
  '@tanstack/ai-gemini/tools',
  '@vercel/blob',
  '@vercel/functions',
  'better-auth',
  'better-auth/adapters/memory',
  'better-auth/api',
  'better-auth/crypto',
  'better-auth/plugins',
  'better-auth/tanstack-start',
  'pg',
  'react-email',
  'react-tweet/api',
  'resend',
  'stripe',
  'takumi-js',
  /^node:/u
]

const BROWSER_ONLY_PACKAGES = ['@ffmpeg/ffmpeg', 'hls.js']

const DEV_TOOLBAR_ALIASES = [
  {
    find: /^~\/components\/premium\/use-is-premium$/u,
    replacement: fileURLToPath(
      new URL('src/components/premium/use-is-premium.dev.ts', import.meta.url)
    )
  },
  {
    find: /^~\/server\/subscription\/subscription\.server$/u,
    replacement: fileURLToPath(
      new URL(
        'src/server/subscription/subscription.dev.server.ts',
        import.meta.url
      )
    )
  }
]

const FASTER_COLD_START_ALIASES = [
  { find: /^arktype$/u, replacement: 'arktype-3' }
]

const ADMIN_ROUTE_ID_PREFIX = '/admin'

const BACKGROUND_LOADED_PACKAGE = String.raw`@sentry[\\/]`
const APP_IMPORTING_PACKAGE = String.raw`@tanstack[\\/](?:react-start|start-)`
const STARTUP_VENDOR_CHUNK = {
  name: 'vendor',
  test: new RegExp(
    String.raw`node_modules[\\/](?!\.pnpm[\\/]|${BACKGROUND_LOADED_PACKAGE}|${APP_IMPORTING_PACKAGE})`,
    'u'
  ),
  tags: ['$initial']
} satisfies Rolldown.CodeSplittingGroup

const BUILD_ANALYSIS_DEVTOOLS = {
  apply: 'build',
  environments: ['client']
} satisfies UserConfig['devtools']

const BROWSER_FLOOR_TARGETS = [
  'chrome111',
  'edge111',
  'firefox128',
  'safari16.4',
  'ios16.4'
]

export default defineConfig(async ({ command, mode }) => {
  // oxlint-disable-next-line node/no-process-env -- the Vite config is the build boundary that loads the mode's env files into the process environment
  const processEnvironment = process.env

  Object.assign(
    processEnvironment,
    loadEnv(mode, process.cwd(), WITHOUT_PREFIX_FILTER)
  )

  applyDeploymentSiteUrl(processEnvironment)

  processEnvironment.VITE_VERCEL_ENV ??=
    processEnvironment.VERCEL_ENV ?? 'development'

  processEnvironment.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG ??=
    processEnvironment.VERCEL_OBSERVABILITY_CLIENT_CONFIG

  const { serverEnv } = await import('./src/env/server.server.ts')

  return {
    resolve: {
      tsconfigPaths: true,
      alias:
        command === 'serve' ? DEV_TOOLBAR_ALIASES : FASTER_COLD_START_ALIASES
    },
    build: {
      target: BROWSER_FLOOR_TARGETS
    },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [STARTUP_VENDOR_CHUNK]
              }
            }
          }
        }
      }
    },
    devtools: processEnvironment.DEVTOOLS ? BUILD_ANALYSIS_DEVTOOLS : false,
    server: {
      port: 3000,
      strictPort: true
    },
    ssr: {
      noExternal: PACKAGES_SHARING_PG_INSTANCE
    },
    optimizeDeps: {
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/core', '@ffmpeg/util', 'hls.js']
    },
    assetsInclude: ['**/*.md'],
    plugins: [
      tailwindcss(),
      scrollDrivenCssGuard(),
      nativeUrlPattern(),
      hlsChunkUrl(),
      tanstackStart({
        serverFns: {
          generateFunctionId: ({ functionName }) => {
            return functionName ===
              `${MEME_EXPORT_FILE_SERVER_FN.name}_createServerFn_handler`
              ? MEME_EXPORT_FILE_SERVER_FN.id
              : undefined
          }
        },
        importProtection: {
          client: {
            specifiers: SERVER_ONLY_PACKAGES
          },
          server: {
            specifiers: BROWSER_ONLY_PACKAGES
          }
        },
        router: {
          quoteStyle: 'single',
          semicolons: false,
          codeSplittingOptions: {
            splitBehavior: ({ routeId }) => {
              if (!routeId.startsWith(ADMIN_ROUTE_ID_PREFIX)) {
                return
              }

              return [
                ['loader', 'component'],
                ['errorComponent'],
                ['notFoundComponent']
              ]
            }
          }
        }
      }),
      react({ compiler: { reportDiagnostics: true } }),
      paraglideVitePlugin({
        project: './project.inlang'
      }),
      prismaVitePlugin('prisma.config.ts'),
      nitro({
        preset: mode === 'e2e' ? 'node-server' : 'vercel',
        sourcemap: true,
        exportConditions: ['!unwasm'],
        vercel: {
          functionRules: {
            '/api/bunny': { maxDuration: MEME_FILL_MAX_DURATION_SECONDS },
            [MEME_FILL_PATH]: { maxDuration: MEME_FILL_MAX_DURATION_SECONDS },
            '/api/cron/ai-fill': {
              maxDuration: MEME_FILL_MAX_DURATION_SECONDS
            }
          }
        },
        routeRules: {
          '/**': {
            headers: {
              ...SECURITY_HEADERS,
              'Cache-Control': 'no-cache'
            }
          },
          ...staticAssetRouteRules,
          '/avatars/**': {
            headers: AVATAR_ASSET_HEADERS
          },
          ...cdnCachedRouteRules,
          '/admin/**': {
            headers: {
              ...SECURITY_HEADERS,
              'X-Robots-Tag': 'noindex, nofollow'
            }
          },
          ...offlinePageRouteRules
        }
      }),
      TanStackNitroPWAPlugin({
        strategies: 'build-sw',
        registerType: 'autoUpdate',
        manifest: false,
        filename: toPublicFilePattern(SERVICE_WORKER_PATHNAME),
        buildSW: {
          swSrc: 'src/service-worker/sw.ts',
          globPatterns: SERVICE_WORKER_PRECACHE_PATTERNS,
          manifestTransforms: [stripIndexHtmlFromPrecacheUrls]
        }
      }),
      sentryTanstackStart({
        org: SENTRY_ORG,
        project: SENTRY_PROJECT,
        authToken: serverEnv.SENTRY_AUTH_TOKEN,
        release: {
          name:
            mode === 'e2e'
              ? E2E_SENTRY_RELEASE
              : serverEnv.VERCEL_GIT_COMMIT_SHA
        },
        sourcemaps: {
          filesToDeleteAfterUpload: ['.vercel/output/**/*.map']
        },
        bundleSizeOptimizations: {
          excludeChannelInjection: true
        },
        autoInstrumentMiddleware: false,
        telemetry: mode !== 'e2e'
      })
    ]
  }
})
